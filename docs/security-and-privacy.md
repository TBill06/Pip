# Security & Privacy Note (Deliverable #6)

## 1. Data Collected & Minimization
- **Location:** Requested on load only to center the map, reverse-geocode city context, and compute active routes. Graceful denial fallback defaults to Downtown St. John's, NL (`47.5615, -52.7126`).
- **Session vs. Long-Term Memory:** Multi-turn conversation history (`conversationHistory[]`) lives ephemerally in client memory and clears on reset. Only explicitly saved preferences persist in PostgreSQL `preferences`. No sensitive traits are inferred.
- **Saved Trips:** Committed to `trips` and `trip_stops` only after explicit user Save (`confirmed: true` validated server-side).
- **Voice Audio:** Default STT runs natively in the browser (`SpeechRecognition`); raw microphone audio is never stored on the server or database.

## 2. Retention & User Deletion Controls
- **Single Trip Delete:** `DELETE /api/trips/:id` (cascades to `trip_stops`).
- **Clear All History:** `DELETE /api/trips` from the History Drawer.
- **Memory CRUD:** `GET / POST / PATCH / DELETE /api/preferences` inside the Memory Drawer to inspect, toggle, edit, or delete saved preferences.
- **Trace Redaction:** `agent_traces` runs `redactForTrace()` before insertion, masking emails, phone numbers, and precise GPS coordinates (`[EMAIL_REDACTED]`, `[PHONE_REDACTED]`, `[COORD_REDACTED]`).

## 3. Secrets Handling & Database Security
- Privileged secrets (`DATABASE_URL`, `GEMINI_API_KEY`, `GOOGLE_MAPS_SERVER_API_KEY`) live only in git-ignored root `.env` (`.env.example` contains blank placeholders).
- Browser receives only domain-restrictable `VITE_GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_MAP_ID`.
- **SSRF-Safe Photo Proxy:** `GET /api/maps/photo?ref=...` proxies Google Places images server-side and validates `ref` strictly against `/^places\/[A-Za-z0-9._-]+\/photos\/[A-Za-z0-9._-]+$/` to block Server-Side Request Forgery and prevent API key exposure.
- **Supabase RLS:** Row-Level Security is enabled across all 6 tables (`users`, `preferences`, `trips`, `trip_stops`, `agent_traces`, `eval_runs`) with no public `anon` policies.
- **Auth Assumption:** Single deterministic demo user ID (`00000000-0000-0000-0000-000000000001`) for evaluation ease; production deployment would derive `user_id` from verified JWT/session middleware.

## 4. Prompt-Injection & AI Safety Controls
- **Untrusted Data Envelope:** User messages and external API descriptions are stripped of control chars and spoofed closing tags, then wrapped in `<untrusted_external_data>`.
- **Structural Least Privilege:** The AI has no SQL, shell, HTTP fetch, or direct database write tools.
- **Confirmation & Honesty Guards:** Trip saves (`confirmed: true` + `Idempotency-Key`), mid-trip route edits (`pendingMod`), closed-venue auto-switch warnings (`open_hours_guard`), and destination-hijack protection all execute deterministically server-side.
- **Verified Adversarial Check:** Eval `T10` and the Engineering Lab's **Adversarial POI Injection** switch confirm embedded prompt-injection text is neutralized and never obeyed.

## 5. API Reliability & Abuse Controls
- `helmet` security headers and CORS locked to `CLIENT_ORIGIN`.
- Rate limiting: `120 req/min` globally on `/api`, **`30 req/min`** on AI endpoints (`/api/agent/*`).
- Bounded timeouts (`8s` Maps, `10s` AI, `12s` TTS) and max `2` retries on transient tool errors.
- Idempotency enforced via `UNIQUE` constraint on `trips.idempotency_key`.
- Payload limits: `1mb` global JSON (`6mb` route-scoped on `/api/voice`).
- Production error handler hides stack traces.

## 6. Driving Safety
- Voice surfaces clearly display *"Keep eyes on road"* / parked & passenger guidance, support hands-free barge-in, avoid encouraging texting while driving, and always preserve immediate touch controls. No safety certification is claimed.