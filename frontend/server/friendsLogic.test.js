import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalPairOrder,
  CODE_ALPHABET,
  generateFriendCode,
  normalizeDisplayName,
  validateDateKey,
  validateMonthKey,
  validateShareStarPayload,
} from './friendsLogic.js';

test('generateFriendCode returns SKY-XXXX from unambiguous alphabet', () => {
  const code = generateFriendCode(() => new Uint8Array([0, 1, 2, 3]));
  assert.equal(code, `SKY-${CODE_ALPHABET[0]}${CODE_ALPHABET[1]}${CODE_ALPHABET[2]}${CODE_ALPHABET[3]}`);
  assert.match(generateFriendCode(), /^SKY-[A-HJ-NP-Z2-9]{4}$/);
});

test('normalizeDisplayName trims, collapses spaces, and caps length', () => {
  assert.equal(normalizeDisplayName('  Mina   Lee  '), 'Mina Lee');
  assert.equal(normalizeDisplayName('A'.repeat(50)).length, 32);
  assert.throws(() => normalizeDisplayName('   '), /display name/);
});

test('canonicalPairOrder sorts consistently and rejects self-pairing', () => {
  assert.deepEqual(canonicalPairOrder('b-id', 'a-id'), ['a-id', 'b-id']);
  assert.deepEqual(canonicalPairOrder('a-id', 'b-id'), ['a-id', 'b-id']);
  assert.throws(() => canonicalPairOrder('same', 'same'), /own friend code/);
});

test('validateMonthKey and validateDateKey validate calendar formats', () => {
  assert.equal(validateMonthKey('2026-12'), '2026-12');
  assert.throws(() => validateMonthKey('2026-13'), /Invalid month/);
  assert.equal(validateDateKey('2026-12-25'), '2026-12-25');
  assert.throws(() => validateDateKey('2026-12-99'), /Invalid dateKey/);
});

test('validateShareStarPayload normalizes valid payloads and rejects bad input', () => {
  const valid = validateShareStarPayload({
    dateKey: '2026-12-25',
    text: '  Made hot chocolate after the walk.  ',
    threadId: 'gold',
    stitchedTime: '21:14',
    seed: 42,
  });
  assert.deepEqual(valid, {
    dateKey: '2026-12-25',
    monthKey: '2026-12',
    day: 25,
    seed: 42,
    threadId: 'gold',
    text: 'Made hot chocolate after the walk.',
    stitchedTime: '21:14',
  });

  assert.throws(
    () => validateShareStarPayload({ dateKey: '2026-12-25', text: '   ' }),
    /short line/,
  );
  assert.throws(
    () => validateShareStarPayload({ dateKey: '2026-12-25', text: 'x'.repeat(1001) }),
    /1,000 characters/,
  );
});
