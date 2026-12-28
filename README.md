# Pip — Agentic, Multimodal Real-Time Navigation Platform

> Take-home technical assessment submission for **Associate AI Engineer** at Hariat.

**Pip** is an AI-powered multi-stop navigation web app built around **St. John's, NL** (with dynamic reverse-geocoded city detection anywhere). Pip turns natural-language text or voice requests into verified, constraint-checked journeys following one core engineering rule:

> **The model proposes and narrates. Deterministic TS functions validates and executes. AI never invents places, coordinates, ratings, prices, hours, distances, or ETAs. except for estimated stop times.**

---

## Features Implemented & Capabilities Mapped

### Core Platform
- **Full-bleed Google Maps Vector Canvas** (`@vis.gl/react-google-maps`) with Light & Midnight Dark themes, a 3D orbiting welcome screen framed by a parallax cloud intro, and a persistent frosted glass card that springs smoothly from center to left rail.
> 🖥️ **Note on Display & Target Viewport:**  
> **Pip** is designed and optimized as a **Desktop / Tablet Web Studio experience** (recommended viewport: 1280px+ width). It leverages full-screen 3D vector map camera choreography, split left-rail conversational sidecars, and docked timeline docks built for wide monitors and vehicle center-console widescreen displays. Mobile responsive refactoring is cataloged in the roadmap.
- **Location Handling:** Automatic browser geolocation on load with graceful denial fallback to Downtown St. John's, NL (`47.5615, -52.7126`).
- **Verified Maps Integration:** Geocoding, Places API (New) (ratings, review counts, `priceRange`, `priceLevel`, `openNow`, `regularOpeningHours`, wheelchair accessibility, SSRF-safe proxied venue photos), and Routes API v2 traffic-aware routing (`DRIVE`, `WALK`, `BICYCLE`).
- **Rich Spatial UI:** Crisp Google-sized teardrop pins anchored to exact GPS coordinates, anchored frosted `PlaceCard` directly above clicked pins, cascading candidate tiles with bold distance readouts, clickable previous route plans inside chat for instant visual comparison, and a collapsible `TripBreakdownBar` with live `- / +` stop duration editing.
- **Persistence & Privacy Controls:** Transactional PostgreSQL saving protected by `Idempotency-Key`, plus Trip History drawer with view, reload, single-delete, and clear-all controls.
- **60fps Live 3D Navigation HUD:** `requestAnimationFrame` look-ahead heading-up camera with shortest-angle heading lerp, live cumulative leg tracking (advancing `Next Stop` accurately), playback/scrub controls (`SIMULATED GPS`), off-route detection & recalculation preserving remaining unvisited stops, and a Classic Address Entry fallback on AI outage/timeout (>10s budget).

### Advanced AI Capabilities
- **A. Agentic Trip-Planning Orchestrator (`planner-v2.3.0`) [Mandatory]:** Structured three-action Intent Engine (`clarify` / `answer` / `ready_to_plan`), Zod validation via `@nav/shared`, bounded retries (max 2), simulated transient tool-failure recovery, pass-through `via: true` corridors, and explicit confirmation before saving trips or committing mid-trip edits.
- **B. Constraint-Solving & Multi-Objective Optimizer:** Pure TypeScript solver supporting arrival deadlines, `avoidTolls`, `avoidHighways`, `openNow`, wheelchair accessibility, `early`/`mid`/`late` stop intent, longest-dwell anchor search with `rankPreference: 'DISTANCE'`, true 2-stop tour detour scoring with **cluster bonus**, **anti-backtrack guard** (>2.5 km zig-zag override with honest explanation), closed-venue confirmation guardrail, and 1-click conflict fixes.
- **C. Conversational Voice Agent:** Single persistent WebGL1 liquid-glass `VoiceOrb` flying smoothly between chat header and voice panel, instant Browser Web Speech API STT, Vercel AI SDK `generateSpeech` (`gemini-3.8-flash-lite-tts`, WAV output) with graceful `speechSynthesis` fallback, echo-cancelled **hands-free mid-sentence barge-in**, quiet-by-default chat toggle, driving-safety notice and live **mid-trip modification** (`POST /api/agent/modify`) requiring explicit confirmation.
- **D. Persistent, Privacy-Aware Trip Memory:** PostgreSQL `preferences` table separated from ephemeral `conversationHistory[]`, full CRUD inside the Memory Drawer, and live applied-preference chips on route cards.
- **F. Proactive Disruption Intelligence:** `Close Road` trigger during Live Nav explicitly labeled `SIMULATED_EVENT` (not a live DOT feed), computing a real alternate Google Routes detour via `viaPoints` while preserving every remaining unvisited stop.
- **I. Self-Checking Eval Suite & Observability:** Automated 12-case `npm run eval` harness persisting runs to PostgreSQL `eval_runs` and auto-generating [`docs/eval-report.md`](docs/eval-report.md), plus PII-redacted `agent_traces` logging and the toggleable **Engineering Lab (`⌘E` / `Ctrl+E`)**.
- **J. AI Security & Prompt-Injection Resistance:** `<untrusted_external_data>` boundary sanitization, closing-tag stripping, SSRF-safe photo proxy regex, no SQL/HTTP tools exposed to the model, server-side confirmation checks, Helmet, CORS, rate limiting, and Supabase RLS enabled.

---

## Acceptance Scenarios Covered (7 / 7)

| # | Scenario | How It's Satisfied |
| :--- | :--- | :--- |
| 1 | **Ambiguous request** | *"I'm craving tacos"* / *"indoor golf"* returns verified Google Places candidate tiles + map pins without guessing or inventing venues. |
| 2 | **Constraint conflict** | Impossible deadline (e.g., *"Avalon Mall, coffee and fuel in 20 min"*) flags exact minutes short with deterministic 1-click fixes. |
| 3 | **Mid-trip change** | During Live 3D Nav, tap **Mic** → *"Add a pharmacy after the gas station"* calculates real ETA impact on remaining stops and waits for confirmation. |
| 4 | **Untrusted place content** | Toggle **Adversarial POI Injection** in Engineering Lab (`⌘E`); embedded instructions stay isolated inside `<untrusted_external_data>` and are ignored. |
| 5 | **Provider/model outage** | Toggle **AI Timeout Outage** in Engineering Lab (`⌘E`); smoothly falls back to Classic Address Entry preserving typed text. |
| 6 | **Personalization control** | Add/toggle/delete preferences in **Memory Drawer**; active preferences immediately shape future plans. |
| 7 | **Disruption & uncertainty** | Tap **Close Road** inside Live Nav Sim Controls; displays `SIMULATED_EVENT` badge, source disclaimer, time impact, and detour confirmation. |

---

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, `@vis.gl/react-google-maps`, Lucide Icons, custom WebGL1 `VoiceOrb`
- **Backend:** Node.js, Express.js, TypeScript, Zod, Helmet, `express-rate-limit`
- **Database:** PostgreSQL (Supabase hosted, pure SQL schema migrations via `pg`, optional local `docker-compose.yml`)
- **AI / Voice:** Vercel AI SDK (`generateText` + `Output.object`, `generateSpeech`), Google Gemini (`gemini-3.5-flash-lite` text + `gemini-3.8-flash-lite-tts` speech), Browser Web Speech API (STT)
- **Maps:** Google Maps Platform (Maps JS Vector, Places API New, Routes API v2, Geocoding API)

---

## Setup Instructions

```bash
# 1. Clone and install workspace dependencies
git clone <REPO_URL>
cd nav
npm install

# 2. Configure environment variables
# Create a env file and add:
# DATABASE_URL, GEMINI_API_KEY, GOOGLE_MAPS_SERVER_API_KEY,
# VITE_GOOGLE_MAPS_API_KEY, VITE_GOOGLE_MAPS_MAP_ID, AI_MODEL,
# PORT=4000
# NODE_ENV=development
# CLIENT_ORIGIN=http://localhost:5173
# and optional AI_INPUT_COST_PER_M / AI_OUTPUT_COST_PER_M

# 3. Apply the 6-table PostgreSQL schema
npm run db:migrate

# 4. Start backend (http://localhost:4000) and frontend (http://localhost:5173)
npm run dev

# 5. Run automated evaluation suite (generates docs/eval-report.md)
npm run eval

# 6. Typecheck all workspaces
npm run typecheck
```

---

## What I Personally Designed, Verified & AI Tools Used
- **Personally designed, tested & verified:** The Monorepo & 6-table PostgreSQL architecture, finalizing providers (staying on Google Maps Platform for ToS compliance and avoiding deprecated OpenAI standalone TTS endpoints), iterative real-world testing in St. John's (identifying and fixing Geocoding `locality` collapse, U-turn/rating scoring bias, `rankPreference: 'DISTANCE'` clustering around anchor stops, `candidateKind` destination-hijack guard, `via: true` pass-through insertion without reordering caller waypoints, closed-venue guardrail, live-route grounded Q&A, exact live leg tracking in Live Nav preserving remaining stops on off-route/closure, WebGL pin anchoring, 60fps camera lerping, and hands-free barge-in tuning), plus local end-to-end verification and evaluation reporting.
- **AI coding tools used:** Gemini AI Studio - Google Gemini's Helium and Hydrogen models were used as chat for scaffolding, writing up functions and logic, iterative debugging, shader blending, and documentation drafting. All architecture decisions, prompts, testing, and final code were reviewed and verified personally.

---

## Documentation
- [Architecture & AI Design Doc](docs/architecture-and-ai-design.md)
- [Security & Privacy Doc](docs/security-and-privacy.md)
- [Evaluation & Test Report](docs/eval-report.md)
