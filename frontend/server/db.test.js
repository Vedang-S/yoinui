import assert from 'node:assert/strict';
import test from 'node:test';
import { errorResponse, resolveConnectionString } from './db.js';

test('resolveConnectionString handles standard, prefixed, quoted, and psql-wrapped URLs', () => {
  assert.equal(
    resolveConnectionString({ DATABASE_URL: 'postgresql://u:p@host/db' }),
    'postgresql://u:p@host/db',
  );
  assert.equal(
    resolveConnectionString({ POSTGRES_URL: 'postgres://u:p@host/db2' }),
    'postgres://u:p@host/db2',
  );
  assert.equal(
    resolveConnectionString({ NEON_PROD_DATABASE_URL: 'postgresql://u:p@neon/db3' }),
    'postgresql://u:p@neon/db3',
  );
  assert.equal(
    resolveConnectionString({ DATABASE_URL: '"postgresql://u:p@host/quoted"' }),
    'postgresql://u:p@host/quoted',
  );
  assert.equal(
    resolveConnectionString({
      DATABASE_URL: "psql 'postgresql://u:p@host/copied?sslmode=require'",
    }),
    'postgresql://u:p@host/copied?sslmode=require',
  );
  assert.equal(resolveConnectionString({}), '');
});

test('errorResponse exposes flagged 503 messages and 4xx errors while masking unexpected 500s', async () => {
  const exposedErr = Object.assign(new Error('Database is not connected yet.'), {
    status: 503,
    expose: true,
  });
  const res503 = errorResponse(exposedErr, 'Generic fallback.');
  assert.equal(res503.status, 503);
  assert.deepEqual(await res503.json(), { error: 'Database is not connected yet.' });

  const clientErr = Object.assign(new Error('Invalid friend code.'), { status: 400 });
  const res400 = errorResponse(clientErr, 'Generic fallback.');
  assert.equal(res400.status, 400);
  assert.deepEqual(await res400.json(), { error: 'Invalid friend code.' });

  const internalErr = new Error('Sensitive stack detail');
  const res500 = errorResponse(internalErr, 'Generic fallback.');
  assert.equal(res500.status, 500);
  assert.deepEqual(await res500.json(), { error: 'Generic fallback.' });
});
