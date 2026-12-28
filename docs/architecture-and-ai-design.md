# Architecture & AI Design Note (Deliverable #5)

## 1. Architecture Diagram & Trust Boundaries

```mermaid
flowchart TB
    subgraph Client["Untrusted Browser Client (React 19 + Vite + Tailwind)"]
        Hero[Welcome Slate + 3D Orbit + CloudCurtain]
        Chat[Chat Rail + Clickable Plans + Candidate Tiles]
        Breakdown[TripBreakdownBar + Anchored PlaceCard]
        Voice[Flying WebGL VoiceOrb + Web Speech STT + Barge-In]
        Nav[60fps 3D LiveNavHUD + Live Leg Tracker]
        Lab[Engineering Lab Drawer - Cmd+E]
    end

    subgraph Server["Trusted Node.js + Express + TypeScript Backend"]
        Sec[Helmet · CORS · Rate Limit · Zod]
        Orch[orchestrator.ts - planner-v2.3.0]
        Mod[modifier.ts - Mid-Trip Proposal]
        Opt[optimizer.ts - Pure TS Constraint Solver]
        Guard[security.ts - Untrusted Envelope & Redaction]
        AI[ai.adapter.ts - Vercel AI SDK]
        VoiceAd[voice.adapter.ts - AI SDK generateSpeech]
        MapsAd[maps.adapter.ts - Google Adapter + Photo Proxy]
    end

    subgraph External["External APIs (Keys Server-Side Only)"]
        Gemini[Google Gemini API]
        GMaps[Google Places New / Routes v2 / Geocoding]
    end

    subgraph DB["PostgreSQL (Supabase, RLS Enabled)"]
        Tables[(users · preferences · trips · trip_stops · agent_traces · eval_runs)]
    end

    Hero & Chat & Breakdown & Voice & Nav & Lab -->|REST JSON / WAV| Sec
    Sec --> Orch & Mod & MapsAd & VoiceAd
    Orch --> Guard --> AI --> Gemini
    Orch --> MapsAd --> GMaps
    Orch --> Opt --> MapsAd
    Mod --> AI & MapsAd
    VoiceAd --> Gemini
    Orch & Sec --> Tables
```

### Trust Boundaries
1. **Browser → Express API:** All inputs, coordinates, and photo references are untrusted and validated strictly with shared Zod schemas (`@nav/shared`).
2. **External Data → AI Model:** User text and external place summaries are sanitized and wrapped inside `<untrusted_external_data>` XML delimiters with passive-data system rules.
3. **AI Model → Backend Services:** The model has **zero SQL, shell, HTTP fetch, or DB write tools**. It outputs typed intents; deterministic TypeScript performs all routing math and enforces explicit confirmation gates before saving trips or committing mid-trip edits.
4. **Express API → PostgreSQL:** Parameterized `pg` queries only; Supabase RLS enabled with no permissive public `anon` policies.

---

## 2. Layered Backend Design (`Adapters → Services → Routes`)

- **`shared/` (`@nav/shared`):** Shared TypeScript types and Zod schemas used by both client and server.
- **`server/src/adapters/`:** Provider-isolated translators with explicit timeouts (`8s` maps, `10s` AI, `12s` TTS):
  - `ai.adapter.ts` — Vercel AI SDK `generateText` + `Output.object()` and `generateNaturalText()`, leaving `temperature` unset to respect provider defaults.
  - `maps.adapter.ts` — `reverseGeocodeCity()` (cached), `geocodePlace()`, `searchPlaces()` (`RELEVANCE` for Q&A/clarify, `DISTANCE` for corridor stop clustering), `computeRoute()` (preserving caller waypoint order while inserting `via: true` corridors geographically), and SSRF-safe `fetchPlacePhoto()`.
  - `voice.adapter.ts` — Vercel AI SDK `generateSpeech` with `google.speech('gemini-3.8-flash-lite-tts')` returning playable WAV bytes directly (no manual PCM header wrapping or extra rewrite hop).
- **`server/src/services/`:**
  - `orchestrator.ts` (`planner-v2.3.0`) — 3-action intent extraction (`clarify` / `answer` / `ready_to_plan`), destination-hijack guard, closed-venue guardrail, longest-dwell anchor stop resolution, live-routes grounded Q&A (`answerWithLiveFacts`), bounded retries, trace logging, and natural narration (`narrateTrip`).
  - `optimizer.ts` — Pure TypeScript solver: U-turn & detour projection, low-rating guard (`<3.0`), joint 2-stop tour detour + cluster bonus, `early → mid → late` ordering with anti-backtrack override (`>2.5 km`), route deduplication, and deterministic deadline conflict fixes.
  - `modifier.ts` — Mid-trip stop add/remove proposal keeping unvisited remaining stops and returning ETA delta for explicit confirmation.
- **`server/src/routes/`:** Thin Express REST routers (`/api/agent`, `/api/maps`, `/api/trips`, `/api/preferences`, `/api/voice`, `/api/routes/recalculate`, `/api/disruptions/simulate`, `/api/health`).

---

## 3. PostgreSQL Schema (6 Tables)

1. **`users`** — minimal demo identity.
2. **`preferences`** — explicit long-term memory (`pref_key`, `pref_value`, `category`, `enabled`), separated from ephemeral session chat.
3. **`trips`** — confirmed trips with `idempotency_key TEXT UNIQUE` preventing duplicate saves on retry/double-click.
4. **`trip_stops`** — ordered stops cascading on trip delete.
5. **`agent_traces`** — PII-redacted execution traces (`prompt_version`, `model`, `latency_ms`, tokens, `est_cost_usd`, `tools_called`, `retries`, `error_code`).
6. **`eval_runs`** — stored results from `npm run eval`.

---

## 4. Model, Voice & Provider Decisions

- **Text / Reasoning:** `gemini-3.5-flash-lite` behind Vercel AI SDK for fast structured planning (~`0.9–1.2s`) and concise narration (~`0.5–0.8s`). `temperature` is deliberately unset to respect provider defaults.
- **STT:** Browser Web Speech API (`en-CA`) for instant zero-latency dictation and zero raw audio uploads.
- **TTS:** `gemini-3.8-flash-lite-tts` via Vercel AI SDK `generateSpeech`, with graceful fallback to browser `speechSynthesis` when daily quota is reached. (OpenAI standalone TTS models were avoided due to scheduled deprecation in Jan 2027.)
- **Voices & Personas:** Selectable in Settings (`Sulafat`, `Aoede`, `Puck`, `Kore`; personas `Co-Pilot`, `NL Local`, `Unhinged`) applied directly during generation/narration—zero extra rewrite LLM hop.
- **Maps:** Single-provider **Google Maps Platform** to honor ToS and access `accessibilityOptions`, `priceRange`, `regularOpeningHours`, `photos`, `rankPreference: 'DISTANCE'`, and `via: true` corridors.

---

## 5. Prompt Strategy & Structured Tooling

Prompt version: **`planner-v2.3.0`**
- **`clarify`:** Triggered only for vague destination categories/activities or ambiguous stops; enforces full category phrases (e.g., `"shopping mall"`, never bare `"mall"`), fills `destinationQuery` when already known, and never guesses venues from memory.
- **`answer`:** Grounded read-only Q&A powered by real Google Places metadata + live Google Routes travel-time deltas (`answerWithLiveFacts`), plus graceful handling of accidental voice filler without running Google searches or modifying routes.
- **`ready_to_plan`:** Extracts explicitly requested stops only, promotes errands when no destination exists, maps round-trip `"home"` safely to user origin, keeps brand+category words together, preserves user-named brands while letting auto-picked generic stops re-cluster when anchor stops change, and enforces destination-hijack protection.
- **Natural Narration (`narrateTrip`):** Uses only verified deterministic facts, formats durations `>59m` as hours + minutes, warns if a venue is closed, mentions anti-backtrack adjustments, and summarizes only deltas on follow-ups. Screen text and spoken text always match.

---

## 6. Observed Latency & Cost

Measured across St. John's multi-turn testing:
- **Intent call:** ~`850 – 1,250 ms`
- **Natural narration call:** ~`535 – 810 ms`
- **End-to-end trip plan (AI + Places + Routes + Narration):** ~`2.7 – 4.5 s` (comfortably below the `10s` timeout budget)
- **TTS synthesis:** ~`1.5 – 3.4 s` (with occasional provider spikes up to ~`9s`)
- **Text token cost:** Computed solely from explicit `AI_INPUT_COST_PER_M` / `AI_OUTPUT_COST_PER_M` env vars (kept strictly separate from Google Maps & Voice API billing). Observed Flash-Lite text turns ranged **~$0.0005 – $0.0012 USD/turn**.

---

## 7. Known Limitations & Honest Roadmap

- **Simulated Telemetry & Disruptions:** Live Nav displays `SIMULATED GPS` and road closures carry `SIMULATED_EVENT` badges—no live DOT feed or automotive safety certification is claimed.
- **Transit Multi-Stop:** Google Routes API v2 does not support intermediate waypoints for `TRANSIT`; supported modes are `DRIVE`, `WALK`, and `BICYCLE`.
- **ETA Confidence:** Reflects the real delta between Google's traffic-aware `duration` and `staticDuration` rather than a trained historical ML model (**Cap E** deferred).
- **TTS Daily Quota:** Gemini TTS free tier has a daily cap; chat defaults to quiet mode and falls back gracefully to browser `speechSynthesis`.
- **Deferred Capabilities:** Multimodal parking-sign vision (**Cap G**), curated local-note RAG (**Cap H**), native OS/CarPlay wake-word activation, and multi-user authentication.
- **Desktop/Widescreen Form Factor:** Optimized for desktop/laptop browsers and widescreen in-dash displays. Mobile portrait refactoring is intentionally deferred.
