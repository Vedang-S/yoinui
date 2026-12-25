export const DEFAULT_PHOTO_LAYOUT = {
  align: 'center',
  size: 'medium',
  tiltDeg: -3,
  turnDeg: 0,
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  angleDeg: 0,
  inCanvas: false,
  canvasX: 50,
  canvasY: 50,
  canvasWidthPct: 54,
};

const VALID_ALIGNS = ['left', 'center', 'right'];
const VALID_SIZES = ['small', 'medium', 'full'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function normalizeAngle180(deg) {
  let a = (((deg + 180) % 360) + 360) % 360 - 180;
  if (a === -180) a = 180;
  return roundTo(a, 1);
}

/**
 * Normalizes a photo's scrapbook layout metadata against safe defaults while
 * preserving unknown future fields (such as x/y coordinates for freeform canvas).
 *
 * @param {object | null | undefined} raw
 */
export function normalizePhotoLayout(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PHOTO_LAYOUT };
  }

  const align = VALID_ALIGNS.includes(raw.align)
    ? raw.align
    : DEFAULT_PHOTO_LAYOUT.align;

  const size = VALID_SIZES.includes(raw.size)
    ? raw.size
    : DEFAULT_PHOTO_LAYOUT.size;

  const tiltDeg =
    typeof raw.tiltDeg === 'number' && Number.isFinite(raw.tiltDeg)
      ? Math.max(-12, Math.min(12, raw.tiltDeg))
      : DEFAULT_PHOTO_LAYOUT.tiltDeg;

  const normalizedTurn =
    typeof raw.turnDeg === 'number' && Number.isFinite(raw.turnDeg)
      ? ((Math.round(raw.turnDeg / 90) * 90) % 360 + 360) % 360
      : DEFAULT_PHOTO_LAYOUT.turnDeg;

  const offsetX =
    typeof raw.offsetX === 'number' && Number.isFinite(raw.offsetX)
      ? roundTo(clamp(raw.offsetX, -120, 120), 1)
      : DEFAULT_PHOTO_LAYOUT.offsetX;

  const offsetY =
    typeof raw.offsetY === 'number' && Number.isFinite(raw.offsetY)
      ? roundTo(clamp(raw.offsetY, -80, 80), 1)
      : DEFAULT_PHOTO_LAYOUT.offsetY;

  const scale =
    typeof raw.scale === 'number' && Number.isFinite(raw.scale)
      ? roundTo(clamp(raw.scale, 0.4, 2.0), 3)
      : DEFAULT_PHOTO_LAYOUT.scale;

  const angleDeg =
    typeof raw.angleDeg === 'number' && Number.isFinite(raw.angleDeg)
      ? normalizeAngle180(raw.angleDeg)
      : DEFAULT_PHOTO_LAYOUT.angleDeg;

  const inCanvas = Boolean(raw.inCanvas);

  const canvasX =
    typeof raw.canvasX === 'number' && Number.isFinite(raw.canvasX)
      ? roundTo(clamp(raw.canvasX, 8, 92), 1)
      : DEFAULT_PHOTO_LAYOUT.canvasX;

  const canvasY =
    typeof raw.canvasY === 'number' && Number.isFinite(raw.canvasY)
      ? roundTo(clamp(raw.canvasY, 10, 90), 1)
      : DEFAULT_PHOTO_LAYOUT.canvasY;

  const canvasWidthPct =
    typeof raw.canvasWidthPct === 'number' && Number.isFinite(raw.canvasWidthPct)
      ? roundTo(clamp(raw.canvasWidthPct, 26, 88), 1)
      : DEFAULT_PHOTO_LAYOUT.canvasWidthPct;

  return {
    ...raw,
    align,
    size,
    tiltDeg,
    turnDeg: normalizedTurn,
    offsetX,
    offsetY,
    scale,
    angleDeg,
    inCanvas,
    canvasX,
    canvasY,
    canvasWidthPct,
  };
}

/**
 * Builds an initial layout for a photo added directly into the unified
 * scrapbook canvas, gently staggering multiple prints.
 */
export function createCanvasPhotoLayout(index = 0) {
  const safeIdx = typeof index === 'number' && Number.isFinite(index) ? index : 0;
  return normalizePhotoLayout({
    ...DEFAULT_PHOTO_LAYOUT,
    inCanvas: true,
    tiltDeg: 0,
    angleDeg: ((safeIdx % 3) - 1) * 3 || -3,
    canvasX: clamp(50 + ((safeIdx % 3) - 1) * 10, 20, 80),
    canvasY: clamp(50 + (safeIdx % 2 === 0 ? -4 : 6), 22, 78),
    canvasWidthPct: 54,
  });
}

/**
 * Merges in-canvas photo positioning, sizing, and rotation values while
 * keeping coordinates safely bounded inside the canvas.
 */
export function applyCanvasPhotoTransform(layout, patch) {
  const current = normalizePhotoLayout(layout);
  if (!patch || typeof patch !== 'object') {
    return { ...current, inCanvas: true };
  }
  return normalizePhotoLayout({
    ...current,
    inCanvas: true,
    canvasX: patch.canvasX ?? current.canvasX,
    canvasY: patch.canvasY ?? current.canvasY,
    canvasWidthPct: patch.canvasWidthPct ?? current.canvasWidthPct,
    scale: patch.scale ?? current.scale,
    angleDeg: patch.angleDeg ?? current.angleDeg,
    turnDeg: patch.turnDeg ?? current.turnDeg,
    tiltDeg: patch.tiltDeg ?? current.tiltDeg,
  });
}

/**
 * Computes combined CSS rotation angle in degrees.
 */
export function getPhotoRotationDeg(layout) {
  const current = normalizePhotoLayout(layout);
  return current.turnDeg + current.tiltDeg + current.angleDeg;
}
