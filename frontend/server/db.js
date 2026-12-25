import { neon, NeonDbError } from '@neondatabase/serverless';

export { NeonDbError };

let cachedSql = null;
let cachedConnUrl = null;
let schemaPromise = null;

const KNOWN_DB_ENV_KEYS = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'NEON_DATABASE_URL',
  'POSTGRES_PRISMA_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
];

function cleanConnectionString(raw) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (!value) return '';

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  const psqlMatch = value.match(/^psql\s+['"]?(postgres(?:ql)?:\/\/\S+?)['"]?$/i);
  if (psqlMatch) {
    return psqlMatch[1];
  }

  return value;
}

/**
 * Resolves a Neon Postgres connection string from standard or prefixed Vercel
 * integration environment variables, trimming accidental quotes or `psql` prefix.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {string}
 */
export function resolveConnectionString(env = process.env) {
  if (!env || typeof env !== 'object') return '';

  for (const key of KNOWN_DB_ENV_KEYS) {
    const cleaned = cleanConnectionString(env[key]);
    if (cleaned) return cleaned;
  }

  for (const [key, value] of Object.entries(env)) {
    if (key.endsWith('_DATABASE_URL') || key.endsWith('_POSTGRES_URL')) {
      const cleaned = cleanConnectionString(value);
      if (cleaned) return cleaned;
    }
  }

  return '';
}

export function createHttpError(status, message, { expose = status < 500 } = {}) {
  const error = new Error(message);
  error.status = status;
  error.expose = expose;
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
          sketch_json JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (device_id, date_key)
        )
      `;
      await sql`
        ALTER TABLE yoinui_shared_stars
          ADD COLUMN IF NOT EXISTS sketch_json JSONB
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
      'Database is not connected yet. Add Neon Postgres (DATABASE_URL) in Vercel Environment Variables and redeploy.',
      { expose: true },
    );
  }
  if (!/^postgres(?:ql)?:\/\//i.test(connUrl)) {
    throw createHttpError(
      503,
      'DATABASE_URL on Vercel must start with postgres:// or postgresql://.',
      { expose: true },
    );
  }
  if (!cachedSql || cachedConnUrl !== connUrl) {
    cachedSql = neon(connUrl);
    cachedConnUrl = connUrl;
    schemaPromise = null;
  }
  try {
    await ensureSchema(cachedSql);
  } catch (err) {
    console.error('[yoinui-api:db]', err);
    throw createHttpError(
      503,
      'Could not connect to Neon Postgres. Check DATABASE_URL in Vercel Environment Variables and redeploy.',
      { expose: true },
    );
  }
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
  if (status >= 500) {
    console.error('[yoinui-api]', err);
  }
  const message =
    (err?.expose === true || status < 500) && err instanceof Error && err.message
      ? err.message
      : fallbackMessage;
  return jsonResponse({ error: message }, status);
}
