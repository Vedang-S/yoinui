import { formatDateKeyParts } from './keepsakeDate.js';

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Builds year-grouped miniature month quilt tiles for fast navigation without
 * showing missed-day boxes or streak counts.
 *
 * @param {Array<object>} entries
 * @param {Array<object>} months
 * @param {string} currentMonthKey
 */
export function buildYearQuilt(entries = [], months = [], currentMonthKey) {
  const safeCurrent =
    typeof currentMonthKey === 'string' && /^\d{4}-\d{2}$/.test(currentMonthKey)
      ? currentMonthKey
      : '2026-01';
  const currentYear = Number(safeCurrent.slice(0, 4));
  const currentMonth = Number(safeCurrent.slice(5, 7));

  const themeByMonth = new Map();
  const yearsSet = new Set([currentYear]);
  const populatedMonthsByYear = new Map();

  const markMonth = (monthKey) => {
    if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) return;
    const yr = Number(monthKey.slice(0, 4));
    const mo = Number(monthKey.slice(5, 7));
    if (!Number.isFinite(yr) || mo < 1 || mo > 12) return;
    yearsSet.add(yr);
    if (!populatedMonthsByYear.has(yr)) {
      populatedMonthsByYear.set(yr, new Set());
    }
    populatedMonthsByYear.get(yr).add(mo);
  };

  for (const monthRecord of months) {
    if (monthRecord?.monthKey && monthRecord?.themeId) {
      themeByMonth.set(monthRecord.monthKey, monthRecord.themeId);
      markMonth(monthRecord.monthKey);
    }
  }

  const entriesByMonth = new Map();
  for (const entry of entries) {
    if (!entry?.monthKey) continue;
    markMonth(entry.monthKey);
    if (!entriesByMonth.has(entry.monthKey)) {
      entriesByMonth.set(entry.monthKey, []);
    }
    entriesByMonth.get(entry.monthKey).push(entry);
  }

  const years = Array.from(yearsSet).sort((a, b) => b - a);
  const byYear = {};

  for (const year of years) {
    const extraMonths = populatedMonthsByYear.get(year) ?? new Set();
    const maxMonth = year === currentYear ? currentMonth : 12;
    const monthNumbers = new Set();
    for (let m = 1; m <= maxMonth; m += 1) {
      monthNumbers.add(m);
    }
    for (const m of extraMonths) {
      monthNumbers.add(m);
    }

    byYear[year] = Array.from(monthNumbers)
      .sort((a, b) => a - b)
      .map((monthNumber) => {
        const padded = String(monthNumber).padStart(2, '0');
        const monthKey = `${year}-${padded}`;
        const monthEntries = entriesByMonth.get(monthKey) ?? [];
        return {
          monthKey,
          monthNumber,
          shortLabel: SHORT_MONTHS[monthNumber - 1],
          displayMonth: `${LONG_MONTHS[monthNumber - 1]} ${year}`,
          themeId: themeByMonth.get(monthKey) ?? null,
          starCount: monthEntries.length,
          hasFavourite: monthEntries.some((item) => Boolean(item.favourite)),
          stars: monthEntries.slice(0, 12).map((item) => ({
            day: item.day,
            seed: item.seed ?? item.day,
          })),
        };
      });
  }

  return { years, byYear };
}

/**
 * Returns the 1st of the following month ('YYYY-MM-01') so a sealed star
 * unties gently at month's end.
 *
 * @param {string} dateKey
 * @returns {string}
 */
export function getMonthEndUnsealDateKey(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return '';
  }
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(5, 7));
  if (month === 12) {
    return `${year + 1}-01-01`;
  }
  return `${year}-${String(month + 1).padStart(2, '0')}-01`;
}

/**
 * Returns true while an entry is still tied shut with a ribbon.
 *
 * @param {object | null | undefined} entry
 * @param {string | null | undefined} todayDateKey
 * @returns {boolean}
 */
export function isEntrySealed(entry, todayDateKey) {
  if (!entry?.sealedUntil || typeof entry.sealedUntil !== 'string') {
    return false;
  }
  if (!todayDateKey || typeof todayDateKey !== 'string') {
    return false;
  }
  return todayDateKey < entry.sealedUntil;
}

/**
 * Finds unsealed stars stitched on the same calendar month & day in earlier
 * years, sorted newest-first with a `yearsAgo` label value.
 */
export function getOnThisDayEchoes(entries = [], todayDateKey) {
  if (typeof todayDateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(todayDateKey)) {
    return [];
  }
  const todayYear = Number(todayDateKey.slice(0, 4));
  const monthDaySuffix = todayDateKey.slice(4); // '-MM-DD'

  return entries
    .filter((entry) => {
      if (!entry?.dateKey || typeof entry.dateKey !== 'string') return false;
      if (isEntrySealed(entry, todayDateKey)) return false;
      if (!entry.dateKey.endsWith(monthDaySuffix)) return false;
      const entryYear = Number(entry.dateKey.slice(0, 4));
      return Number.isFinite(entryYear) && entryYear < todayYear;
    })
    .sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)))
    .map((entry) => ({
      ...entry,
      yearsAgo: todayYear - Number(entry.dateKey.slice(0, 4)),
    }));
}

/**
 * Collects stars for a year-end reveal booklet: prefers the user's Kept Close
 * favourites in chronological order, or falls back to the latest unsealed star
 * from each stitched month.
 */
export function getYearRevealStars(entries = [], year, todayDateKey = null) {
  const yearPrefix = `${year}-`;
  const yearEntries = entries
    .filter(
      (entry) =>
        entry?.dateKey &&
        String(entry.dateKey).startsWith(yearPrefix) &&
        !isEntrySealed(entry, todayDateKey),
    )
    .sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)));

  if (yearEntries.length === 0) {
    return { mode: 'highlights', stars: [] };
  }

  const favourites = yearEntries.filter((entry) => Boolean(entry.favourite));
  if (favourites.length > 0) {
    return { mode: 'favourites', stars: favourites };
  }

  const latestByMonth = new Map();
  for (const entry of yearEntries) {
    latestByMonth.set(entry.monthKey, entry);
  }
  return {
    mode: 'highlights',
    stars: Array.from(latestByMonth.values()).sort((a, b) =>
      String(a.dateKey).localeCompare(String(b.dateKey)),
    ),
  };
}

/**
 * Builds a purely visual chronological sequence of thread colours stitched
 * during `year` (no charts or percentages).
 */
export function buildThreadTapestry(entries = [], year, resolveColorFn) {
  const yearPrefix = `${year}-`;
  return entries
    .filter(
      (entry) =>
        entry?.dateKey && String(entry.dateKey).startsWith(yearPrefix),
    )
    .sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)))
    .map((entry) => ({
      dateKey: entry.dateKey,
      color: typeof resolveColorFn === 'function' ? resolveColorFn(entry.threadId) : null,
      favourite: Boolean(entry.favourite),
    }));
}

/**
 * Filters and sorts local keepsake entries newest-first by text/date query and
 * gentle attachment/keepsake category.
 *
 * @param {Array<object>} entries
 * @param {Record<string, { hasPhoto?: boolean, hasVideo?: boolean, hasVoice?: boolean, hasSketch?: boolean }>} mediaSummaryByDate
 * @param {{ query?: string, filter?: string, todayDateKey?: string | null }} [options]
 */
export function filterKeepsakeEntries(
  entries = [],
  mediaSummaryByDate = {},
  { query = '', filter = 'all', todayDateKey = null } = {},
) {
  const normalizedQuery =
    typeof query === 'string' ? query.trim().toLowerCase() : '';

  return [...entries]
    .sort((a, b) => String(b.dateKey ?? '').localeCompare(String(a.dateKey ?? '')))
    .filter((entry) => {
      if (!entry?.dateKey) return false;
      const summary = mediaSummaryByDate?.[entry.dateKey] ?? {};

      if (filter === 'scrapbook') {
        if (!summary.hasSketch && !summary.hasPhoto && !summary.hasVideo) {
          return false;
        }
      } else if (filter === 'media') {
        if (!summary.hasPhoto && !summary.hasVideo) {
          return false;
        }
      } else if (filter === 'voice') {
        if (!summary.hasVoice) {
          return false;
        }
      } else if (filter === 'shared') {
        if (!entry.sharedWithFriends) {
          return false;
        }
      } else if (filter === 'favourite') {
        if (!entry.favourite) {
          return false;
        }
      }

      if (!normalizedQuery) return true;
      const sealed = isEntrySealed(entry, todayDateKey);
      const text =
        !sealed && typeof entry.text === 'string'
          ? entry.text.toLowerCase()
          : '';
      const displayDate = formatDateKeyParts(entry.dateKey)
        .displayDate.toLowerCase();
      return (
        text.includes(normalizedQuery) ||
        displayDate.includes(normalizedQuery) ||
        entry.dateKey.includes(normalizedQuery)
      );
    });
}

/**
 * Picks a random saved entry ("reach into the jar"), avoiding the excluded date
 * when more than one star exists and skipping currently sealed entries.
 */
export function pickRandomEntry(
  entries = [],
  excludeDateKey = null,
  rand = Math.random,
  todayDateKey = null,
) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const openEntries = todayDateKey
    ? entries.filter((item) => !isEntrySealed(item, todayDateKey))
    : entries;
  if (openEntries.length === 0) return null;
  const pool =
    excludeDateKey && openEntries.length > 1
      ? openEntries.filter((item) => item.dateKey !== excludeDateKey)
      : openEntries;
  if (pool.length === 0) return openEntries[0];
  const idx = Math.floor(rand() * pool.length) % pool.length;
  return pool[idx];
}

/**
 * Formats the age of the last encrypted backup as a calm, non-guilting phrase.
 */
export function formatRelativeBackupAge(timestamp, nowMs = Date.now()) {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return 'No encrypted backup yet';
  }
  const diffMs = Math.max(0, nowMs - timestamp);
  const days = Math.floor(diffMs / 86_400_000);
  if (days === 0) return 'Backed up today';
  if (days === 1) return 'Backed up yesterday';
  if (days < 30) return `Backed up ${days} days ago`;

  const formatted = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp));
  return `Backed up ${formatted}`;
}

/**
 * Counts keepsake entries in each browseable category shelf.
 *
 * @param {Array<object>} entries
 * @param {Record<string, { hasPhoto?: boolean, hasVideo?: boolean, hasVoice?: boolean, hasSketch?: boolean }>} mediaSummaryByDate
 */
export function countKeepsakeCategories(entries = [], mediaSummaryByDate = {}) {
  const counts = {
    total: 0,
    scrapbook: 0,
    media: 0,
    voice: 0,
    shared: 0,
    favourite: 0,
  };

  for (const entry of entries) {
    if (!entry?.dateKey) continue;
    counts.total += 1;
    const summary = mediaSummaryByDate?.[entry.dateKey] ?? {};
    if (summary.hasSketch || summary.hasPhoto || summary.hasVideo) {
      counts.scrapbook += 1;
    }
    if (summary.hasPhoto || summary.hasVideo) {
      counts.media += 1;
    }
    if (summary.hasVoice) {
      counts.voice += 1;
    }
    if (entry.sharedWithFriends) {
      counts.shared += 1;
    }
    if (entry.favourite) {
      counts.favourite += 1;
    }
  }

  return counts;
}

/**
 * Returns the conflicting kept-close entry in the same month if the user tries
 * to mark a different star as kept close, or null when no switch is needed.
 *
 * @param {object | null | undefined} entry
 * @param {object | null | undefined} monthFavourite
 * @returns {object | null}
 */
export function getKeepCloseConflict(entry, monthFavourite) {
  if (
    !entry ||
    !monthFavourite ||
    entry.favourite ||
    !monthFavourite.favourite ||
    monthFavourite.monthKey !== entry.monthKey ||
    monthFavourite.dateKey === entry.dateKey
  ) {
    return null;
  }
  return monthFavourite;
}

/**
 * Returns a calm, time-of-day greeting for the Keepsake Drawer header.
 *
 * @param {Date} [now]
 */
export function getWarmTimeGreeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 4) return 'Late night sky';
  if (hour < 12) return 'Quiet morning';
  if (hour < 17) return 'Warm afternoon';
  if (hour < 21) return 'Cozy evening';
  return 'Quiet night';
}

export const YEAR_REVEAL_VARIATIONS = [
  'bloom',
  'unfold',
  'drift-left',
  'drift-right',
  'lantern-rise',
  'spiral-settle',
  'curtain-reveal',
  'ripple-ring',
  'pendulum-swing',
  'constellation-drop',
  'tilt-postcard',
  'shimmer-fade',
];

/**
 * Randomly assigns a cozy reveal animation variation to each page while
 * guaranteeing adjacent pages never share the same variation.
 *
 * @param {number} count
 * @param {() => number} [rand]
 * @returns {string[]}
 */
export function pickPageVariations(count, rand = Math.random) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const result = [];
  let previous = null;

  for (let i = 0; i < total; i += 1) {
    const pool =
      previous && YEAR_REVEAL_VARIATIONS.length > 1
        ? YEAR_REVEAL_VARIATIONS.filter((id) => id !== previous)
        : YEAR_REVEAL_VARIATIONS;
    const picked = pool[Math.floor(rand() * pool.length) % pool.length];
    result.push(picked);
    previous = picked;
  }

  return result;
}
