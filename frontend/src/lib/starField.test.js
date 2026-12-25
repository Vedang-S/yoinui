import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStarVertices, getStarSeed, seededNoise } from './starField.js';

test('getStarSeed is deterministic and within valid positive integer bounds', () => {
  const a = getStarSeed('2026-12-14');
  const b = getStarSeed('2026-12-14');
  const c = getStarSeed('2026-12-15');

  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(Number.isInteger(a));
  assert.ok(a >= 1 && a <= 2147483647);
});

test('seededNoise returns deterministic values in [-1, 1]', () => {
  const n1 = seededNoise(42, 3);
  const n2 = seededNoise(42, 3);
  assert.equal(n1, n2);
  for (let i = 0; i < 20; i += 1) {
    const v = seededNoise(17, i);
    assert.ok(v >= -1 && v <= 1);
  }
});

test('buildStarVertices returns deterministic organic vertices around center', () => {
  const v1 = buildStarVertices(5, 0.43, 0.14, 123, 21, 34, 34);
  const v2 = buildStarVertices(5, 0.43, 0.14, 123, 21, 34, 34);
  const v3 = buildStarVertices(5, 0.43, 0.14, 456, 21, 34, 34);

  assert.equal(v1.length, 10);
  assert.deepEqual(v1, v2);
  assert.notDeepEqual(v1, v3);
  for (const [x, y] of v1) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
    assert.ok(Math.hypot(x - 34, y - 34) <= 30);
  }
});
