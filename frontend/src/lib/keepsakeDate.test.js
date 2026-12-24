import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canWriteKeepsakeDate,
  compareMonthKeys,
  formatDateKeyParts,
  formatStitchTime,
  getKeepsakeDate,
  getLocalTimeString,
  getMonthMetadata,
  msUntilNextRollover,
  shiftMonthKey,
} from './keepsakeDate.js';

test('treats 23:59:59 as the same calendar day', () => {
  const res = getKeepsakeDate(new Date(2026, 11, 14, 23, 59, 59));
  assert.equal(res.dateKey, '2026-12-14');
  assert.equal(res.monthKey, '2026-12');
  assert.equal(res.day, 14);
  assert.ok(typeof res.weekdayShort === 'string' && res.weekdayShort.length > 0);
});

test('treats 00:00:00 through 03:59:59 as previous keepsake day', () => {
  const midnight = getKeepsakeDate(new Date(2026, 11, 14, 0, 0, 0));
  const beforeFour = getKeepsakeDate(new Date(2026, 11, 14, 3, 59, 59));

  assert.equal(midnight.dateKey, '2026-12-13');
  assert.equal(beforeFour.dateKey, '2026-12-13');
});

test('rolls over at exactly 04:00:00 local time', () => {
  const atFour = getKeepsakeDate(new Date(2026, 11, 14, 4, 0, 0));
  assert.equal(atFour.dateKey, '2026-12-14');
  assert.equal(atFour.day, 14);
});

test('rolls back safely across month boundary before 4am', () => {
  const res = getKeepsakeDate(new Date(2026, 4, 1, 2, 30, 0));
  assert.equal(res.dateKey, '2026-04-30');
  assert.equal(res.monthKey, '2026-04');
  assert.equal(res.daysInMonth, 30);
});

test('rolls back safely across year boundary before 4am', () => {
  const res = getKeepsakeDate(new Date(2027, 0, 1, 1, 15, 0));
  assert.equal(res.dateKey, '2026-12-31');
  assert.equal(res.monthKey, '2026-12');
  assert.equal(res.year, 2026);
});

test('rolls back safely across leap day in 2028', () => {
  const res = getKeepsakeDate(new Date(2028, 2, 1, 3, 0, 0));
  assert.equal(res.dateKey, '2028-02-29');
  assert.equal(res.monthKey, '2028-02');
  assert.equal(res.daysInMonth, 29);
});

test('handles DST-adjacent dates consistently via local calendar fields', () => {
  const springForwardBeforeFour = getKeepsakeDate(new Date(2026, 2, 8, 1, 30, 0));
  const springForwardAtFour = getKeepsakeDate(new Date(2026, 2, 8, 4, 0, 0));
  assert.equal(springForwardBeforeFour.dateKey, '2026-03-07');
  assert.equal(springForwardAtFour.dateKey, '2026-03-08');
});

test('formatDateKeyParts resolves day, month, and short weekday', () => {
  const parts = formatDateKeyParts('2026-12-13');
  assert.equal(parts.dateKey, '2026-12-13');
  assert.equal(parts.monthKey, '2026-12');
  assert.equal(parts.day, 13);
  assert.equal(parts.year, 2026);
  assert.ok(parts.weekdayShort.length >= 2);
});

test('canWriteKeepsakeDate allows only today across midnight and 4am cutoff', () => {
  const lateNight = new Date(2026, 11, 13, 23, 59, 59);
  const afterMidnight = new Date(2026, 11, 14, 0, 0, 0);
  const beforeFour = new Date(2026, 11, 14, 3, 59, 59);
  const atFour = new Date(2026, 11, 14, 4, 0, 0);

  assert.equal(canWriteKeepsakeDate('2026-12-13', lateNight), true);
  assert.equal(canWriteKeepsakeDate('2026-12-13', afterMidnight), true);
  assert.equal(canWriteKeepsakeDate('2026-12-13', beforeFour), true);
  assert.equal(canWriteKeepsakeDate('2026-12-14', beforeFour), false);
  assert.equal(canWriteKeepsakeDate('2026-12-13', atFour), false);
  assert.equal(canWriteKeepsakeDate('2026-12-14', atFour), true);
  assert.equal(canWriteKeepsakeDate('2026-12-12', lateNight), false);
});

test('computes msUntilNextRollover to next local 4am', () => {
  const atTwoAm = new Date(2026, 11, 14, 2, 0, 0, 0);
  const atTenAm = new Date(2026, 11, 14, 10, 0, 0, 0);

  assert.equal(msUntilNextRollover(atTwoAm), 2 * 60 * 60 * 1000);
  assert.equal(msUntilNextRollover(atTenAm), 18 * 60 * 60 * 1000);
});

test('getMonthMetadata handles leap-year February and regular months', () => {
  const febLeap = getMonthMetadata('2028-02');
  const dec = getMonthMetadata('2026-12');
  assert.equal(febLeap.daysInMonth, 29);
  assert.equal(dec.daysInMonth, 31);
  assert.equal(dec.year, 2026);
  assert.equal(dec.month, 12);
});

test('shiftMonthKey and compareMonthKeys handle year rollovers cleanly', () => {
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2026-12', -2), '2026-10');
  assert.equal(compareMonthKeys('2025-12', '2026-01'), -1);
  assert.equal(compareMonthKeys('2026-12', '2026-12'), 0);
  assert.equal(compareMonthKeys('2027-01', '2026-12'), 1);
});

test('getLocalTimeString formats midnight, grace window, and evening as HH:MM', () => {
  assert.equal(getLocalTimeString(new Date(2026, 11, 24, 0, 5, 0)), '00:05');
  assert.equal(getLocalTimeString(new Date(2026, 11, 24, 3, 45, 0)), '03:45');
  assert.equal(getLocalTimeString(new Date(2026, 11, 24, 21, 9, 0)), '21:09');
});

test('formatStitchTime formats HH:MM strings, falls back to numeric timestamps, and rejects invalid inputs', () => {
  const fromString = formatStitchTime('21:42');
  assert.ok(typeof fromString === 'string' && /\d+:\d{2}/.test(fromString));

  const fallbackMs = new Date(2026, 11, 24, 8, 15, 0).getTime();
  const fromFallback = formatStitchTime(null, fallbackMs);
  assert.ok(typeof fromFallback === 'string' && /\d+:\d{2}/.test(fromFallback));

  assert.equal(formatStitchTime(null, null), null);
  assert.equal(formatStitchTime('25:99', undefined), null);
  assert.equal(formatStitchTime('', undefined), null);
});
