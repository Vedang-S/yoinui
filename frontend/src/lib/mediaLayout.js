export const DEFAULT_PHOTO_LAYOUT = {
  align: 'center',
  size: 'medium',
  tiltDeg: -3,
  turnDeg: 0,
};

const VALID_ALIGNS = ['left', 'center', 'right'];
const VALID_SIZES = ['small', 'medium', 'full'];
const TILT_STEPS = [-3, 0, 3];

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

  return {
    ...raw,
    align,
    size,
    tiltDeg,
    turnDeg: normalizedTurn,
  };
}

/**
 * Cycles alignment: left -> center -> right -> left.
 */
export function cyclePhotoAlign(layout) {
  const current = normalizePhotoLayout(layout);
  const idx = VALID_ALIGNS.indexOf(current.align);
  return {
    ...current,
    align: VALID_ALIGNS[(idx + 1) % VALID_ALIGNS.length],
  };
}

/**
 * Cycles size: small -> medium -> full -> small.
 */
export function cyclePhotoSize(layout) {
  const current = normalizePhotoLayout(layout);
  const idx = VALID_SIZES.indexOf(current.size);
  return {
    ...current,
    size: VALID_SIZES[(idx + 1) % VALID_SIZES.length],
  };
}

/**
 * Cycles subtle scrapbook tilt: -3 -> 0 -> +3 -> -3.
 */
export function cyclePhotoTilt(layout) {
  const current = normalizePhotoLayout(layout);
  const idx = TILT_STEPS.indexOf(current.tiltDeg);
  return {
    ...current,
    tiltDeg: TILT_STEPS[(idx + 1) % TILT_STEPS.length],
  };
}

/**
 * Rotates a photo by +90 degrees modulo 360.
 */
export function turnPhoto90(layout) {
  const current = normalizePhotoLayout(layout);
  return {
    ...current,
    turnDeg: (current.turnDeg + 90) % 360,
  };
}

/**
 * Computes combined CSS rotation angle in degrees.
 */
export function getPhotoRotationDeg(layout) {
  const current = normalizePhotoLayout(layout);
  return current.turnDeg + current.tiltDeg;
}
