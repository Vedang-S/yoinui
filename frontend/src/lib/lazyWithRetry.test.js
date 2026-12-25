import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWithRetry } from './lazyWithRetry.js';

test('loadWithRetry resolves immediately on first-try success', async () => {
  let calls = 0;
  const result = await loadWithRetry(async () => {
    calls += 1;
    return { default: 'ok' };
  });
  assert.deepEqual(result, { default: 'ok' });
  assert.equal(calls, 1);
});

test('loadWithRetry retries and succeeds after transient failures', async () => {
  let calls = 0;
  const result = await loadWithRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        throw new Error(`Transient error ${calls}`);
      }
      return { default: 'recovered' };
    },
    { retries: 2, retryDelayMs: 5, timeoutMs: 200 },
  );
  assert.deepEqual(result, { default: 'recovered' });
  assert.equal(calls, 3);
});

test('loadWithRetry rejects cleanly after exhausting retries', async () => {
  let calls = 0;
  await assert.rejects(
    loadWithRetry(
      async () => {
        calls += 1;
        throw new Error('Chunk missing');
      },
      { retries: 2, retryDelayMs: 5, timeoutMs: 200 },
    ),
    /Chunk missing/,
  );
  assert.equal(calls, 3);
});

test('loadWithRetry rejects with a timeout error when an importer hangs', async () => {
  await assert.rejects(
    loadWithRetry(
      () => new Promise(() => {}),
      { retries: 0, retryDelayMs: 5, timeoutMs: 25 },
    ),
    /too long to load/i,
  );
});
