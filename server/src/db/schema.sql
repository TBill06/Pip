CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name TEXT NOT NULL DEFAULT 'Guest',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seeding a single deterministic user for local and evaluator setups
INSERT INTO users (id, display_name)
VALUES ('00000000-0000-0000-0000-000000000001', 'USER 0')
ON CONFLICT (id) DO NOTHING;

-- 2. User preferences table
CREATE TABLE IF NOT EXISTS preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pref_key TEXT NOT NULL,
  pref_value TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general'
    CHECK (category IN ('routing', 'accessibility', 'fuel', 'places', 'general')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, pref_key)
);

-- 3. Planned / confirmed / completed trips table
CREATE TABLE IF NOT EXISTS trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT UNIQUE,
  title TEXT NOT NULL,
  raw_request TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('draft', 'confirmed', 'active', 'completed', 'cancelled')),
  route_mode TEXT NOT NULL DEFAULT 'fastest'
    CHECK (route_mode IN ('fastest', 'fewest_stops', 'accessible', 'eco')),
  arrival_deadline TIMESTAMPTZ,
  origin_label TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  total_distance_m INTEGER NOT NULL DEFAULT 0,
  total_duration_s INTEGER NOT NULL DEFAULT 0,
  static_duration_s INTEGER,
  encoded_polyline TEXT,
  applied_preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Ordered Waypoints / stops belonging to trips table
CREATE TABLE IF NOT EXISTS trip_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_order INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('origin', 'waypoint', 'destination')),
  place_id TEXT,
  name TEXT NOT NULL,
  address TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  estimated_stay_min INTEGER NOT NULL DEFAULT 0,
  accessibility_verified BOOLEAN,
  data_source TEXT NOT NULL DEFAULT 'google_places',
  UNIQUE (trip_id, stop_order)
);

-- 5. Observability: PII-redacted AI agent execution traces
CREATE TABLE IF NOT EXISTS agent_traces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  prompt_version TEXT NOT NULL,
  model TEXT NOT NULL,
  outcome_type TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER,
  est_cost_usd NUMERIC(10, 6),
  tools_called JSONB NOT NULL DEFAULT '[]'::jsonb,
  retries INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  redacted_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Automated evaluation suite runs
CREATE TABLE IF NOT EXISTS eval_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_label TEXT NOT NULL,
  total_cases INTEGER NOT NULL,
  passed_cases INTEGER NOT NULL,
  failed_cases INTEGER NOT NULL,
  avg_latency_ms INTEGER,
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_user_created ON trips(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trip_stops_trip ON trip_stops(trip_id, stop_order);
CREATE INDEX IF NOT EXISTS idx_preferences_user ON preferences(user_id, enabled);
CREATE INDEX IF NOT EXISTS idx_agent_traces_created ON agent_traces(created_at DESC);