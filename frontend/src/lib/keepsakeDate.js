export const GRACE_HOUR = 4;

/**
 * Formats a local Date into the UI display fields used across sky and day views.
 *
 * @param {Date} date
 */
function formatLocalCalendarDate(date) {
  const year = date.getFullYear();
  const monthIndex = date.getMonth();
  const month = monthIndex + 1;
  const day = date.getDate();

  const monthPadded = String(month).padStart(2, '0');
  const dayPadded = String(day).padStart(2, '0');
  const monthKey = `${year}-${monthPadded}`;
  const dateKey = `${monthKey}-${dayPadded}`;
  const daysInMonth = new Date(year, month, 0).getDate();

  const weekdayShort = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
  }).format(date);

  const displayMonth = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(date);

  const displayDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);

  return {
    dateKey,
    monthKey,
    year,
    month,
    day,
    daysInMonth,
    weekdayShort,
    displayMonth,
    displayDate,
  };
}

/**
 * Returns the keepsake calendar date for a given local timestamp.
 * Hours before 04:00 local time belong to the previous calendar day.
 * Uses local calendar arithmetic so DST clock changes and month/year/leap-year
 * boundaries resolve safely.
 *
 * @param {Date} [now]
 */
export function getKeepsakeDate(now = new Date()) {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const dayOfMonth = now.getDate();
  const hours = now.getHours();

  const effective =
    hours < GRACE_HOUR
      ? new Date(year, monthIndex, dayOfMonth - 1)
      : new Date(year, monthIndex, dayOfMonth);

  return formatLocalCalendarDate(effective);
}

/**
 * Parses a 'YYYY-MM-DD' dateKey into local calendar display parts.
 *
 * @param {string} dateKey
 */
export function formatDateKeyParts(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey ?? ''));
  if (!match) {
    throw new Error(`Invalid keepsake dateKey: ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const localDate = new Date(year, month - 1, day);
  return formatLocalCalendarDate(localDate);
}

/**
 * Returns true only when `dateKey` matches the current keepsake "today"
 * (respecting the 4am local time grace window). Past and future days return false.
 *
 * @param {string} dateKey
 * @param {Date} [now]
 * @returns {boolean}
 */
export function canWriteKeepsakeDate(dateKey, now = new Date()) {
  return dateKey === getKeepsakeDate(now).dateKey;
}

/**
 * Parses a 'YYYY-MM' monthKey into month metadata and formatted heading.
 *
 * @param {string} monthKey
 */
export function getMonthMetadata(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey ?? ''));
  if (!match) {
    throw new Error(`Invalid keepsake monthKey: ${monthKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const daysInMonth = new Date(year, month, 0).getDate();
  const displayMonth = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1));

  return {
    monthKey: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
    daysInMonth,
    displayMonth,
  };
}

/**
 * Shifts a 'YYYY-MM' monthKey by `deltaMonths` across year boundaries.
 *
 * @param {string} monthKey
 * @param {number} deltaMonths
 * @returns {string}
 */
export function shiftMonthKey(monthKey, deltaMonths) {
  const { year, month } = getMonthMetadata(monthKey);
  const shifted = new Date(year, month - 1 + deltaMonths, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Compares two 'YYYY-MM' monthKeys chronologically (-1, 0, 1).
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareMonthKeys(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Computes milliseconds from `now` until the next local 04:00:00.000 rollover.
 * Uses local Date construction rather than adding 24h in ms so DST shifts
 * land on local 4am accurately.
 *
 * @param {Date} [now]
 * @returns {number}
 */
export function msUntilNextRollover(now = new Date()) {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const dayOfMonth = now.getDate();
  const hours = now.getHours();

  const targetDay = hours >= GRACE_HOUR ? dayOfMonth + 1 : dayOfMonth;
  const target = new Date(year, monthIndex, targetDay, GRACE_HOUR, 0, 0, 0);

  return Math.max(1000, target.getTime() - now.getTime());
}

/**
 * Captures the current local time of day as a timezone-stable 24-hour 'HH:MM' string.
 *
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalTimeString(date = new Date()) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Formats a saved 'HH:MM' stitch time (or legacy numeric timestamp fallback)
 * for display using the user's locale hour/minute format.
 *
 * @param {string | null | undefined} stitchedTime
 * @param {number | null | undefined} [fallbackTimestamp]
 * @returns {string | null}
 */
export function formatStitchTime(stitchedTime, fallbackTimestamp) {
  let target = null;

  if (typeof stitchedTime === 'string') {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(stitchedTime.trim());
    if (match) {
      target = new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
    }
  }

  if (!target && typeof fallbackTimestamp === 'number' && Number.isFinite(fallbackTimestamp)) {
    target = new Date(fallbackTimestamp);
  }

  if (!target || Number.isNaN(target.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(target);
}
