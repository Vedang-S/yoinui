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
 * Deterministic signed pseudo-random noise in [-1, 1] for organic star shapes.
 *
 * @param {number} seed
 * @param {number} index
 * @returns {number}
 */
export function seededNoise(seed, index) {
  const value = Math.sin(seed * 91.3458 + index * 47.153) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/**
 * Computes hand-placed star polygon vertices around `(cx, cy)` with
 * deterministic tilt and slight per-arm irregularity so every stitched star
 * feels organic and renders identically in SVG and Canvas exports.
 *
 * @param {number} pointsCount
 * @param {number} innerRatio
 * @param {number} jitter
 * @param {number} seed
 * @param {number} [outerRadius]
 * @param {number} [cx]
 * @param {number} [cy]
 * @returns {Array<[number, number]>}
 */
export function buildStarVertices(
  pointsCount,
  innerRatio,
  jitter,
  seed,
  outerRadius = 21,
  cx = 34,
  cy = 34,
) {
  const innerRadius = outerRadius * innerRatio;
  const tilt = (((seed % 240) / 240) - 0.5) * 0.44;
  const startAngle = -Math.PI / 2 + tilt;
  const step = Math.PI / pointsCount;

  const vertices = [];
  for (let i = 0; i < pointsCount * 2; i += 1) {
    const baseRadius = i % 2 === 0 ? outerRadius : innerRadius;
    const radiusScale = 1 + seededNoise(seed, i * 2) * jitter;
    const angleShift = seededNoise(seed, i * 2 + 1) * (jitter * 0.45);
    const radius = baseRadius * radiusScale;
    const angle = startAngle + i * step + angleShift;
    vertices.push([
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
    ]);
  }
  return vertices;
}
