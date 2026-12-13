import { getMonthMetadata } from './keepsakeDate.js';
import { getStarSeed } from './starField.js';

export const WEEKDAY_HEADERS = [
  { id: 'mon', label: 'Mon', tiltDeg: -4.2, offsetY: 2.5 },
  { id: 'tue', label: 'Tue', tiltDeg: 3.1, offsetY: -4 },
  { id: 'wed', label: 'Wed', tiltDeg: -2.5, offsetY: 4.5 },
  { id: 'thu', label: 'Thu', tiltDeg: 4.1, offsetY: -2 },
  { id: 'fri', label: 'Fri', tiltDeg: -3.8, offsetY: 3.5 },
  { id: 'sat', label: 'Sat', tiltDeg: 2.4, offsetY: -4.5 },
  { id: 'sun', label: 'Sun', tiltDeg: -3.2, offsetY: 2 },
];

const LABEL_ANCHORS = ['bottom-right', 'bottom', 'bottom-left'];

/**
 * Converts JS Date.prototype.getDay() (0=Sun..6=Sat) to Monday-first index (0=Mon..6=Sun).
 *
 * @param {number} jsWeekday
 * @returns {number}
 */
export function getMondayColumnIndex(jsWeekday) {
  return (jsWeekday + 6) % 7;
}

function seededSigned(seed, salt) {
  const value = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Builds a Monday-first calendar cell grid for `monthKey` ('YYYY-MM') with
 * generous deterministic hand-stitched drift, star size variety, and organic
 * label anchors so stars stay legible by week without feeling rigid.
 *
 * @param {string} monthKey
 */
export function getMonthCalendarLayout(monthKey) {
  const { year, month, daysInMonth } = getMonthMetadata(monthKey);
  const firstDayWeekday = new Date(year, month - 1, 1).getDay();
  const firstColumn = getMondayColumnIndex(firstDayWeekday);
  const rowCount = Math.ceil((firstColumn + daysInMonth) / 7);
  const totalCells = rowCount * 7;

  const cells = [];

  for (let i = 0; i < totalCells; i += 1) {
    const day = i - firstColumn + 1;
    const col = i % 7;
    const row = Math.floor(i / 7);

    if (day < 1 || day > daysInMonth) {
      cells.push({
        kind: 'blank',
        key: `${monthKey}-blank-${i}`,
        col,
        row,
      });
      continue;
    }

    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;
    const seed = getStarSeed(dateKey);

    // Keep outer Monday/Sunday columns from drifting past mobile edges
    const rawX = seededSigned(seed, 1) * 11;
    const offsetX =
      col === 0
        ? clamp(rawX, -4, 10)
        : col === 6
          ? clamp(rawX, -10, 4)
          : rawX;

    const rowWave = Math.sin(row * 1.45 + month * 0.7) * 3.5;
    const offsetY = clamp(seededSigned(seed, 2) * 11.5 + rowWave, -14, 14);

    const sizeUnit = (seededSigned(seed, 3) + 1) / 2;
    const starSize = Math.round(38 + sizeUnit * 10);

    const anchorIdx = Math.abs(seed) % LABEL_ANCHORS.length;
    const labelAnchor = LABEL_ANCHORS[anchorIdx];

    cells.push({
      kind: 'day',
      key: dateKey,
      dateKey,
      day,
      col,
      row,
      offsetX: Number(offsetX.toFixed(1)),
      offsetY: Number(offsetY.toFixed(1)),
      starSize,
      labelAnchor,
    });
  }

  return {
    monthKey,
    year,
    month,
    daysInMonth,
    firstColumn,
    rowCount,
    cells,
  };
}
