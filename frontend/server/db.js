import { neon, NeonDbError } from '@neondatabase/serverless';

export { NeonDbError };

let cachedSql = null;
let cachedConnUrl = null;
let schemaPromise = null;

function resolveConnectionString() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  return typeof url === 'string' ? url.trim() : '';
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function ensureSchema(sql) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS yoinui_devices (
          device_id TEXT PRIMARY KEY,
          public_key_jwk JSONB NOT NULL,
          display_name TEXT NOT NULL,
          friend_code TEXT NOT NULL UNIQUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS yoinui_friendships (
          device_a TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
          device_b TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (device_a, device_b),
          CHECK (device_a < device_b)
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS yoinui_shared_stars (
          device_id TEXT NOT NULL REFERENCES yoinui_devices(device_id) ON DELETE CASCADE,
          date_key TEXT NOT NULL,
          month_key TEXT NOT NULL,
          day INTEGER NOT NULL,
          seed INTEGER NOT NULL DEFAULT 1,
          thread_id TEXT,
          text TEXT NOT NULL,
          stitched_time TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (device_id, date_key)
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_yoinui_shared_stars_month
          ON yoinui_shared_stars (month_key, device_id)
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

/**
 * Returns a schema-ready Neon serverless SQL tag function.
 */
export async function getSql() {
  const connUrl = resolveConnectionString();
  if (!connUrl) {
    throw createHttpError(
      503,
      'Friend sharing database is not configured yet (set DATABASE_URL on Vercel).',
    );
  }
  if (!cachedSql || cachedConnUrl !== connUrl) {
    cachedSql = neon(connUrl);
    cachedConnUrl = connUrl;
    schemaPromise = null;
  }
  await ensureSchema(cachedSql);
  return cachedSql;
}

/**
 * Returns a JSON Web Response with caching disabled for private friend data.
 */
export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Maps thrown HTTP/validation/database errors to a clean JSON error response.
 */
export function errorResponse(err, fallbackMessage = 'Request failed.') {
  const status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;
  const message =
    status < 500 && err instanceof Error && err.message
      ? err.message
      : fallbackMessage;
  return jsonResponse({ error: message }, status);
}
