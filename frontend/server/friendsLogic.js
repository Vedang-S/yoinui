import {
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
} from '../src/lib/stickers.js';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_SHARED_SKETCH_BYTES = 65536;

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Generates a readable 4-character friend code like "SKY-4H8K" using
 * unambiguous characters (no O/0/I/1).
 *
 * @param {(count: number) => Uint8Array} [getRandomBytes]
 */
export function generateFriendCode(getRandomBytes) {
  let bytes;
  if (typeof getRandomBytes === 'function') {
    bytes = getRandomBytes(4);
  } else {
    bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
  }
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `SKY-${suffix}`;
}

/**
 * Normalizes a chosen display name for friend circles.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeDisplayName(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Choose a display name to create your friend code.');
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    throw new Error('Choose a display name to create your friend code.');
  }
  return cleaned.slice(0, 32);
}

/**
 * Orders two device IDs canonically so mutual friendships are stored once.
 *
 * @param {string} idA
 * @param {string} idB
 * @returns {[string, string]}
 */
export function canonicalPairOrder(idA, idB) {
  if (!idA || !idB || typeof idA !== 'string' || typeof idB !== 'string') {
    throw new Error('Both friend IDs are required.');
  }
  if (idA === idB) {
    throw new Error('That is your own friend code.');
  }
  return idA < idB ? [idA, idB] : [idB, idA];
}

/**
 * Validates a 'YYYY-MM' month key.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function validateMonthKey(raw) {
  if (typeof raw !== 'string' || !MONTH_KEY_RE.test(raw.trim())) {
    throw new Error('Invalid month parameter.');
  }
  return raw.trim();
}

/**
 * Validates a 'YYYY-MM-DD' date key.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function validateDateKey(raw) {
  if (typeof raw !== 'string' || !DATE_KEY_RE.test(raw.trim())) {
    throw new Error('Invalid dateKey parameter.');
  }
  return raw.trim();
}

/**
 * Validates the JSON payload for sharing a star with paired friends.
 * Only lightweight text and style metadata are accepted; media stays local.
 *
 * @param {unknown} body
 */
export function validateShareStarPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new Error('Invalid shared star payload.');
  }
  const dateKey = validateDateKey(body.dateKey);
  const monthKey = dateKey.slice(0, 7);
  const day = Number(dateKey.slice(8, 10));

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length > 1000) {
    throw new Error('Shared stars can be up to 1,000 characters.');
  }

  let sketch = null;
  if (body.sketch && typeof body.sketch === 'object') {
    if (JSON.stringify(body.sketch).length > MAX_SHARED_SKETCH_BYTES) {
      throw new Error('Scrapbook drawing is too large to share.');
    }
    const strokes = normalizeScrapbookStrokes(body.sketch.strokes);
    const stickers = normalizeScrapbookStickers(body.sketch.stickers);
    if (strokes.length > 0 || stickers.length > 0) {
      sketch = { strokes, stickers };
      if (JSON.stringify(sketch).length > MAX_SHARED_SKETCH_BYTES) {
        throw new Error('Scrapbook drawing is too large to share.');
      }
    }
  }

  if (!text && !sketch) {
    throw new Error(
      'Add a line of text, drawing, or sticker to share this star.',
    );
  }

  const threadId =
    typeof body.threadId === 'string' && body.threadId.trim()
      ? body.threadId.trim().slice(0, 32)
      : null;

  const stitchedTime =
    typeof body.stitchedTime === 'string' && TIME_RE.test(body.stitchedTime.trim())
      ? body.stitchedTime.trim()
      : null;

  const rawSeed = Number(body.seed);
  const seed = Number.isInteger(rawSeed) && rawSeed > 0 ? rawSeed : 1;

  return {
    dateKey,
    monthKey,
    day,
    seed,
    threadId,
    text,
    stitchedTime,
    sketch,
  };
}
