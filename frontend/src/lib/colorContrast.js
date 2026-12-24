const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Checks whether a string is a valid 3- or 6-digit hex colour.
 */
export function isValidHexColor(value) {
  return typeof value === 'string' && HEX_PATTERN.test(value.trim());
}

/**
 * Parses a 3- or 6-digit hex color string into RGB channels [0..255].
 */
export function parseHexRgb(hex, fallback = { r: 27, g: 38, b: 33 }) {
  if (typeof hex !== 'string') return fallback;
  const match = HEX_PATTERN.exec(hex.trim());
  if (!match) return fallback;
  const raw =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : match[1];
  return {
    r: parseInt(raw.slice(0, 2), 16),
    g: parseInt(raw.slice(2, 4), 16),
    b: parseInt(raw.slice(4, 6), 16),
  };
}

/**
 * Formats RGB channels [0..255] into a lowercase 6-digit hex string.
 */
export function rgbToHex({ r, g, b }) {
  const toByte = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/**
 * Linearly mixes two hex colors by ratio `amount` in [0, 1].
 */
export function mixHex(hexA, hexB, amount) {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  const t = Math.max(0, Math.min(1, amount));
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

function channelToLinear(byte) {
  const s = byte / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.1 relative luminance for a hex color.
 */
export function getRelativeLuminance(hex) {
  const { r, g, b } = parseHexRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (1..21).
 */
export function getContrastRatio(hexA, hexB) {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Gently shifts a hex ink color lighter (on dark cloth) or darker (on light cloth)
 * only when needed so stickers and sketches remain clearly legible.
 *
 * @param {string} colorHex
 * @param {string} backgroundHex
 * @param {number} [minContrast]
 * @returns {string}
 */
export function ensureVisibleInkColor(colorHex, backgroundHex, minContrast = 3.4) {
  if (!isValidHexColor(colorHex) || !isValidHexColor(backgroundHex)) {
    return colorHex;
  }
  if (getContrastRatio(colorHex, backgroundHex) >= minContrast) {
    return colorHex;
  }

  const isDarkBg = getRelativeLuminance(backgroundHex) <= 0.35;
  const target = isDarkBg ? '#f4eee2' : '#1a2029';
  const steps = [0.22, 0.38, 0.54, 0.7, 0.85, 0.95];

  for (const t of steps) {
    const candidate = mixHex(colorHex, target, t);
    if (getContrastRatio(candidate, backgroundHex) >= minContrast) {
      return candidate;
    }
  }

  return target;
}
