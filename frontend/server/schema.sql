-- Yoinui Friend Sharing schema for Neon Postgres.
-- Also created lazily on cold start in server/db.js.

CREATE TABLE IF NOT EXISTS yoinui_devices (
  device_id TEXT PRIMARY KEY,
  public_key_jwk JSONB NOT NULL,
  display_name TEXT NOT NULL,
  friend_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS yoinui_friendships (
  device_a TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
  device_b TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (device_a, device_b),
  CHECK (device_a < device_b)
);

CREATE TABLE IF NOT EXISTS yoinui_shared_stars (
  device_id TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
  date_key TEXT NOT NULL,
  month_key TEXT NOT NULL,
  day INTEGER NOT NULL,
  seed INTEGER NOT NULL DEFAULT 1,
  thread_id TEXT,
  text TEXT NOT NULL,
  stitched_time TEXT,
  sketch_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (device_id, date_key)
);

CREATE INDEX IF NOT EXISTS idx_yoinui_shared_stars_month
  ON yoinui_shared_stars (month_key, device_id);
