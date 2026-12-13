import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getMondayColumnIndex,
  getMonthCalendarLayout,
  WEEKDAY_HEADERS,
} from './calendarSky.js';

test('WEEKDAY_HEADERS starts on Monday with organic tilts', () => {
  assert.equal(WEEKDAY_HEADERS.length, 7);
  assert.equal(WEEKDAY_HEADERS[0].label, 'Mon');
  assert.equal(WEEKDAY_HEADERS[6].label, 'Sun');
});

test('getMondayColumnIndex maps Sunday to 6 and Monday to 0', () => {
  assert.equal(getMondayColumnIndex(1), 0);
  assert.equal(getMondayColumnIndex(2), 1);
  assert.equal(getMondayColumnIndex(0), 6);
});

test('getMonthCalendarLayout builds 4-row, 5-row, and 6-row Monday-first grids', () => {
  const feb2027 = getMonthCalendarLayout('2027-02');
  assert.equal(feb2027.firstColumn, 0);
  assert.equal(feb2027.rowCount, 4);
  assert.equal(feb2027.cells.length, 28);

  const dec2026 = getMonthCalendarLayout('2026-12');
  assert.equal(dec2026.firstColumn, 1);
  assert.equal(dec2026.rowCount, 5);
  assert.equal(dec2026.cells.length, 35);
  const dec13 = dec2026.cells.find((c) => c.dateKey === '2026-12-13');
  assert.equal(dec13.col, 6);
  assert.equal(dec13.row, 1);

  const aug2026 = getMonthCalendarLayout('2026-08');
  assert.equal(aug2026.firstColumn, 5);
  assert.equal(aug2026.rowCount, 6);
  assert.equal(aug2026.cells.length, 42);
});

test('day offsets, star sizes, and label anchors are deterministic and bounded', () => {
  const first = getMonthCalendarLayout('2026-12');
  const second = getMonthCalendarLayout('2026-12');
  assert.deepEqual(first, second);

  const validAnchors = new Set(['bottom-right', 'bottom', 'bottom-left']);

  for (const cell of first.cells) {
    if (cell.kind !== 'day') continue;
    assert.ok(cell.offsetX >= -11 && cell.offsetX <= 11);
    assert.ok(cell.offsetY >= -14 && cell.offsetY <= 14);
    assert.ok(cell.starSize >= 38 && cell.starSize <= 48);
    assert.ok(validAnchors.has(cell.labelAnchor));
  }
});
