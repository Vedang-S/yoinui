import { parseHexRgb, rgbToHex } from '../lib/colorContrast.js';
import { VALID_MOTION_IDS } from '../lib/skyAnimations.js';
import { BUILTIN_DECORATION_OPTIONS } from '../lib/skyDecorations.js';
import {
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
} from '../lib/stickers.js';
import {
  buildCustomThemeObject,
  createCustomThemeId,
} from './customThemeBuilder.js';

export const CLOTH_CODE_PREFIX = 'YOINUI-CLOTH-v1:';

const VALID_DECORATION_IDS = new Set(
  BUILTIN_DECORATION_OPTIONS.map((option) => option.id),
);
const STRICT_HEX_RE = /^#[0-9a-f]{6}$/i;
const CHUNK_SIZE = 0x8000;

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function bytesToBase64Url(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    let binary = '';
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(base64Url) {
  if (!/^[A-Za-z0-9\-_]+$/.test(base64Url)) {
    throw new Error('That cloth code contains unexpected characters.');
  }
  const padded = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(base64Url.length / 4) * 4, '=');

  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('That cloth code could not be decoded.');
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function runStreamTransform(bytes, StreamCtor) {
  const stream = new StreamCtor('deflate-raw');
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(bytes).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }

  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function assertHexColor(value, label) {
  if (typeof value !== 'string') {
    throw new Error(`That cloth code is missing a valid ${label} colour.`);
  }
  const trimmed = value.trim();
  if (!STRICT_HEX_RE.test(trimmed)) {
    throw new Error(`That cloth code has an invalid ${label} colour.`);
  }
  return rgbToHex(parseHexRgb(trimmed));
}

function normalizeOptionalHexColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!STRICT_HEX_RE.test(trimmed)) return fallback;
  return rgbToHex(parseHexRgb(trimmed));
}

/**
 * Encodes a custom cloth theme recipe into a compact, offline, copy-pasteable
 * Yoinui Cloth Code (`YOINUI-CLOTH-v1:...`). Background photos stay on-device
 * and are omitted so codes remain short and private.
 *
 * @param {object} theme
 * @returns {Promise<{ code: string, droppedPhoto: boolean }>}
 */
export async function encodeThemeShareCode(theme) {
  if (!theme || typeof theme !== 'object') {
    throw new Error('Could not read that cloth theme to share.');
  }

  const meta = theme.customMeta && typeof theme.customMeta === 'object'
    ? theme.customMeta
    : {};
  const colors = theme.colors && typeof theme.colors === 'object'
    ? theme.colors
    : {};
  const ambient = theme.animation?.ambient && typeof theme.animation.ambient === 'object'
    ? theme.animation.ambient
    : null;

  const cloth = normalizeOptionalHexColor(meta.cloth ?? colors.cloth, '#1b2621');
  const thread = normalizeOptionalHexColor(meta.thread ?? colors.thread, '#ece7da');
  const accent = normalizeOptionalHexColor(
    meta.accent ?? colors.threadGold,
    '#d6a46c',
  );
  const actionFill = normalizeOptionalHexColor(
    meta.actionFill ?? theme.craft?.patch?.actionFill,
    accent,
  );

  const rawDecorationMode = meta.decorationMode;
  const ambientKindRaw = meta.ambientKind ?? ambient?.kind ?? 'stitched-night-sky';
  const decorationMode =
    rawDecorationMode === 'custom' ||
    (!rawDecorationMode && ambientKindRaw === 'custom-canvas')
      ? 'custom'
      : 'builtin';

  const builtInCandidate =
    meta.builtInAmbientKind ??
    (ambientKindRaw === 'custom-canvas' ? 'stitched-night-sky' : ambientKindRaw);
  const ambientKind = VALID_DECORATION_IDS.has(builtInCandidate)
    ? builtInCandidate
    : 'stitched-night-sky';

  const motionCandidate = meta.ambientMotion ?? ambient?.motion;
  const ambientMotion =
    typeof motionCandidate === 'string' && VALID_MOTION_IDS.has(motionCandidate)
      ? motionCandidate
      : null;

  const payload = {
    v: 1,
    n: typeof theme.name === 'string' && theme.name.trim()
      ? theme.name.trim().slice(0, 60)
      : 'Shared cloth',
    c: cloth,
    t: thread,
    a: accent,
    f: actionFill,
    d: decorationMode,
    k: ambientKind,
    m: ambientMotion,
  };

  if (decorationMode === 'custom') {
    const strokes = normalizeScrapbookStrokes(
      meta.customStrokes ?? ambient?.customStrokes ?? [],
    );
    const stickers = normalizeScrapbookStickers(
      meta.customStickers ?? ambient?.customStickers ?? [],
    );

    if (strokes.length > 0) {
      payload.s = strokes.map((stroke) => ({
        c: stroke.color,
        w: roundTo(stroke.width, 1),
        p: stroke.points.map(([x, y]) => [roundTo(x, 1), roundTo(y, 1)]),
      }));
    }

    if (stickers.length > 0) {
      payload.st = stickers.map((sticker) => ({
        k: sticker.kind,
        x: roundTo(sticker.x, 1),
        y: roundTo(sticker.y, 1),
        s: roundTo(sticker.scale, 2),
        r: roundTo(sticker.tiltDeg, 1),
        c: sticker.color,
      }));
    }
  }

  const droppedPhoto = Boolean(meta.backgroundImageDataUrl || theme.background?.image);
  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));

  let mode = 'p';
  let finalBytes = rawBytes;

  if (typeof globalThis.CompressionStream === 'function') {
    try {
      const compressed = await runStreamTransform(
        rawBytes,
        globalThis.CompressionStream,
      );
      if (compressed.byteLength > 0 && compressed.byteLength < rawBytes.byteLength) {
        mode = 'z';
        finalBytes = compressed;
      }
    } catch {
      // Fall back cleanly to uncompressed encoding when deflate-raw is unsupported
    }
  }

  return {
    code: `${CLOTH_CODE_PREFIX}${mode}:${bytesToBase64Url(finalBytes)}`,
    droppedPhoto,
  };
}

/**
 * Decodes and validates a Yoinui Cloth Code into a ready-to-save custom theme
 * object with a fresh ID so importing never overwrites an existing cloth.
 *
 * @param {string} rawCode
 * @returns {Promise<{ input: object, theme: object }>}
 */
export async function decodeThemeShareCode(rawCode) {
  if (typeof rawCode !== 'string' || !rawCode.trim()) {
    throw new Error('Paste a Yoinui cloth code to import.');
  }

  const compact = rawCode.replace(/\s+/g, '');
  if (!compact.startsWith(CLOTH_CODE_PREFIX)) {
    throw new Error(
      `Cloth codes should start with "${CLOTH_CODE_PREFIX}".`,
    );
  }

  const remainder = compact.slice(CLOTH_CODE_PREFIX.length);
  const mode = remainder.slice(0, 1);
  const separator = remainder.slice(1, 2);
  const encodedBody = remainder.slice(2);

  if ((mode !== 'z' && mode !== 'p') || separator !== ':' || !encodedBody) {
    throw new Error('That cloth code appears incomplete or malformed.');
  }

  const rawPayloadBytes = base64UrlToBytes(encodedBody);
  let jsonBytes = rawPayloadBytes;

  if (mode === 'z') {
    if (typeof globalThis.DecompressionStream !== 'function') {
      throw new Error('This browser cannot decompress that cloth code.');
    }
    try {
      jsonBytes = await runStreamTransform(
        rawPayloadBytes,
        globalThis.DecompressionStream,
      );
    } catch {
      throw new Error('That cloth code is corrupted or incomplete.');
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    throw new Error('That cloth code could not be read.');
  }

  if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
    throw new Error('That cloth code version is not supported.');
  }

  const cloth = assertHexColor(parsed.c, 'cloth');
  const thread = assertHexColor(parsed.t, 'thread');
  const accent = assertHexColor(parsed.a, 'accent');
  const actionFill = assertHexColor(parsed.f ?? parsed.a, 'button');

  const decorationMode = parsed.d === 'custom' ? 'custom' : 'builtin';
  const ambientKind =
    typeof parsed.k === 'string' && VALID_DECORATION_IDS.has(parsed.k)
      ? parsed.k
      : 'stitched-night-sky';
  const ambientMotion =
    typeof parsed.m === 'string' && VALID_MOTION_IDS.has(parsed.m)
      ? parsed.m
      : undefined;

  const customStrokes =
    decorationMode === 'custom' && Array.isArray(parsed.s)
      ? normalizeScrapbookStrokes(
          parsed.s.map((stroke, idx) => ({
            id: `imp-s-${idx}`,
            color: stroke?.c,
            width: stroke?.w,
            points: stroke?.p,
          })),
        )
      : [];

  const customStickers =
    decorationMode === 'custom' && Array.isArray(parsed.st)
      ? normalizeScrapbookStickers(
          parsed.st.map((sticker, idx) => ({
            id: `imp-st-${idx}`,
            kind: sticker?.k,
            x: sticker?.x,
            y: sticker?.y,
            scale: sticker?.s,
            tiltDeg: sticker?.r,
            color: sticker?.c,
          })),
        )
      : [];

  const input = {
    name:
      typeof parsed.n === 'string' && parsed.n.trim()
        ? parsed.n.trim().slice(0, 60)
        : 'Shared cloth',
    cloth,
    thread,
    accent,
    actionFill,
    decorationMode,
    ambientKind,
    ambientMotion,
    customStrokes,
    customStickers,
    backgroundImageDataUrl: null,
  };

  const now = Date.now();
  const theme = buildCustomThemeObject({
    ...input,
    id: createCustomThemeId(now),
    createdAt: now,
    updatedAt: now,
  });

  return { input, theme };
}
