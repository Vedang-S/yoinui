const MAX_SEED = 2147483647;

/**
 * FNV-1a 32-bit hash returning an unsigned 32-bit integer.
 *
 * @param {string} input
 * @returns {number}
 */
function hashString(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic positive integer seed for Rough.js from a keepsake date key.
 *
 * @param {string} dateKey - Format 'YYYY-MM-DD'
 * @returns {number} Integer in [1, 2147483647]
 */
export function getStarSeed(dateKey) {
  const hashed = hashString(`yoinui-star:${dateKey}`);
  return (hashed % MAX_SEED) + 1;
}

/**
 * Mulberry32 deterministic PRNG returning values in [0, 1).
 *
 * @param {number} seed
 * @returns {() => number}
 */
function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN_X = 14;
const MAX_X = 86;
const MIN_Y = 14;
const MAX_Y = 84;
const BASE_MIN_DISTANCE = 11.5;

/**
 * Generates deterministic, well-spaced sky coordinates (percentages) for all
 * calendar days in a month so stars sit inside safe margins and do not overlap.
 *
 * @param {string} monthKey - Format 'YYYY-MM'
 * @param {number} daysInMonth
 * @returns {Array<{ day: number, xPct: number, yPct: number }>}
 */
export function getMonthStarPositions(monthKey, daysInMonth) {
  const rand = createPrng(hashString(`yoinui-sky:${monthKey}`));
  const positions = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    let minDistance = BASE_MIN_DISTANCE;
    let chosen = null;

    // Try with full minimum separation first, then relax gently if needed
    for (let pass = 0; pass < 4 && !chosen; pass += 1) {
      for (let attempt = 0; attempt < 48; attempt += 1) {
        const xPct = MIN_X + rand() * (MAX_X - MIN_X);
        const yPct = MIN_Y + rand() * (MAX_Y - MIN_Y);

        const tooClose = positions.some((other) => {
          const dx = other.xPct - xPct;
          const dy = other.yPct - yPct;
          return Math.hypot(dx, dy) < minDistance;
        });

        if (!tooClose) {
          chosen = {
            day,
            xPct: Number(xPct.toFixed(2)),
            yPct: Number(yPct.toFixed(2)),
          };
          break;
        }
      }
      minDistance *= 0.82;
    }

    if (!chosen) {
      chosen = {
        day,
        xPct: Number((MIN_X + rand() * (MAX_X - MIN_X)).toFixed(2)),
        yPct: Number((MIN_Y + rand() * (MAX_Y - MIN_Y)).toFixed(2)),
      };
    }

    positions.push(chosen);
  }

  return positions;
}

/**
 * Returns the deterministic sky position for a single day of a month.
 *
 * @param {string} monthKey
 * @param {number} daysInMonth
 * @param {number} day
 * @returns {{ xPct: number, yPct: number }}
 */
export function getStarPositionForDay(monthKey, daysInMonth, day) {
  const all = getMonthStarPositions(monthKey, daysInMonth);
  const match = all.find((item) => item.day === day);
  return match ? { xPct: match.xPct, yPct: match.yPct } : { xPct: 50, yPct: 48 };
}
