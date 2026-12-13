import assert from 'node:assert/strict';
import test from 'node:test';
import { getMonthStarPositions, getStarPositionForDay, getStarSeed } from './starField.js';

test('getStarSeed is deterministic and within valid positive integer bounds', () => {
  const a = getStarSeed('2026-12-14');
  const b = getStarSeed('2026-12-14');
  const c = getStarSeed('2026-12-15');

  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(Number.isInteger(a));
  assert.ok(a >= 1 && a <= 2147483647);
});

test('getMonthStarPositions is deterministic and respects sky margins', () => {
  const first = getMonthStarPositions('2026-12', 31);
  const second = getMonthStarPositions('2026-12', 31);

  assert.deepEqual(first, second);
  assert.equal(first.length, 31);

  for (const pos of first) {
    assert.ok(pos.xPct >= 14 && pos.xPct <= 86, `xPct out of bounds: ${pos.xPct}`);
    assert.ok(pos.yPct >= 14 && pos.yPct <= 84, `yPct out of bounds: ${pos.yPct}`);
  }
});

test('stars in a 31-day month remain spaced apart', () => {
  const positions = getMonthStarPositions('2026-12', 31);
  for (let i = 0; i < positions.length; i += 1) {
    for (let j = i + 1; j < positions.length; j += 1) {
      const dist = Math.hypot(
        positions[i].xPct - positions[j].xPct,
        positions[i].yPct - positions[j].yPct,
      );
      assert.ok(dist >= 5, `Stars ${positions[i].day} and ${positions[j].day} too close: ${dist}`);
    }
  }
});

test('getStarPositionForDay matches month positions', () => {
  const all = getMonthStarPositions('2026-12', 31);
  const day14 = getStarPositionForDay('2026-12', 31, 14);
  assert.deepEqual(day14, { xPct: all[13].xPct, yPct: all[13].yPct });
});
