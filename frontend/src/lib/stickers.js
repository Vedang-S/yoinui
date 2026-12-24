import { ensureVisibleInkColor } from './colorContrast.js';

export const STICKER_LIBRARY = [
  { id: 'star', label: 'Star' },
  { id: 'crescent', label: 'Crescent moon' },
  { id: 'heart', label: 'Heart' },
  { id: 'leaf', label: 'Pressed leaf' },
  { id: 'flower', label: 'Wildflower' },
  { id: 'cloud', label: 'Soft cloud' },
  { id: 'spark', label: 'Twinkle' },
  { id: 'mug', label: 'Warm mug' },
  { id: 'candy-cane', label: 'Candy cane' },
  { id: 'bow', label: 'Twine bow' },
];

const VALID_STICKER_IDS = new Set(STICKER_LIBRARY.map((item) => item.id));

const MAX_STROKES = 80;
const MAX_STICKERS = 40;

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

function normalizePoint(pt) {
  if (!Array.isArray(pt) || pt.length < 2) return null;
  const x = pt[0];
  const y = pt[1];
  if (typeof x !== 'number' || !Number.isFinite(x)) return null;
  if (typeof y !== 'number' || !Number.isFinite(y)) return null;
  return [roundTo(clamp(x, 0, 100), 2), roundTo(clamp(y, 0, 100), 2)];
}

/**
 * Simplifies freehand stroke points in 0..100 percentage space while preserving
 * the start and end points and bounding point count for compact storage.
 *
 * @param {Array<[number, number]>} points
 * @param {number} [minDist]
 * @param {number} [maxPoints]
 * @returns {Array<[number, number]>}
 */
export function simplifyStrokePoints(points, minDist = 0.65, maxPoints = 120) {
  if (!Array.isArray(points) || points.length === 0) return [];

  const cleaned = [];
  for (const raw of points) {
    const pt = normalizePoint(raw);
    if (pt) cleaned.push(pt);
  }
  if (cleaned.length <= 2) return cleaned;

  const minDistSq = minDist * minDist;
  const kept = [cleaned[0]];

  for (let i = 1; i < cleaned.length - 1; i += 1) {
    const prev = kept[kept.length - 1];
    const curr = cleaned[i];
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    if (dx * dx + dy * dy >= minDistSq) {
      kept.push(curr);
    }
  }

  const last = cleaned[cleaned.length - 1];
  const prev = kept[kept.length - 1];
  if (last[0] !== prev[0] || last[1] !== prev[1]) {
    kept.push(last);
  }

  const cap = Math.max(2, Math.round(maxPoints));
  if (kept.length <= cap) return kept;

  const sampled = [kept[0]];
  const step = (kept.length - 1) / (cap - 1);
  for (let i = 1; i < cap - 1; i += 1) {
    sampled.push(kept[Math.round(i * step)]);
  }
  sampled.push(kept[kept.length - 1]);
  return sampled;
}

/**
 * Tests whether a percentage-space point (xPct, yPct) touches a freehand stroke
 * within `radiusPct`, using point-to-segment distance for multi-point curves.
 *
 * @param {{ points?: Array<[number, number]>, width?: number } | null | undefined} stroke
 * @param {number} xPct
 * @param {number} yPct
 * @param {number} [radiusPct]
 * @returns {boolean}
 */
export function hitTestStroke(stroke, xPct, yPct, radiusPct = 4.5) {
  const pts = stroke?.points;
  if (!Array.isArray(pts) || pts.length === 0) return false;
  if (!Number.isFinite(xPct) || !Number.isFinite(yPct)) return false;

  const widthBonus =
    typeof stroke.width === 'number' && Number.isFinite(stroke.width)
      ? stroke.width * 0.35
      : 1.8 * 0.35;
  const effectiveR = Math.max(1, radiusPct) + widthBonus;
  const rSq = effectiveR * effectiveR;

  if (pts.length === 1) {
    const dx = xPct - pts[0][0];
    const dy = yPct - pts[0][1];
    return dx * dx + dy * dy <= rSq;
  }

  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const segDx = x2 - x1;
    const segDy = y2 - y1;
    const lenSq = segDx * segDx + segDy * segDy;

    let closestX = x1;
    let closestY = y1;
    if (lenSq > 0) {
      const t = clamp(((xPct - x1) * segDx + (yPct - y1) * segDy) / lenSq, 0, 1);
      closestX = x1 + t * segDx;
      closestY = y1 + t * segDy;
    }

    const dx = xPct - closestX;
    const dy = yPct - closestY;
    if (dx * dx + dy * dy <= rSq) {
      return true;
    }
  }

  return false;
}

/**
 * Validates and normalizes freehand scrapbook strokes stored in 0..100 coordinates.
 *
 * @param {Array<object> | null | undefined} raw
 */
export function normalizeScrapbookStrokes(raw) {
  if (!Array.isArray(raw)) return [];

  const result = [];
  for (let i = 0; i < raw.length && result.length < MAX_STROKES; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;

    const points = simplifyStrokePoints(item.points, 0.2, 160);
    if (points.length < 1) continue;

    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `stroke-${i}`;
    const color =
      typeof item.color === 'string' && item.color.trim()
        ? item.color.trim()
        : 'thread';
    const width =
      typeof item.width === 'number' && Number.isFinite(item.width)
        ? roundTo(clamp(item.width, 1, 4), 2)
        : 1.8;

    result.push({ id, points, color, width });
  }
  return result;
}

/**
 * Validates and normalizes placed scrapbook stickers stored in 0..100 coordinates.
 *
 * @param {Array<object> | null | undefined} raw
 */
export function normalizeScrapbookStickers(raw) {
  if (!Array.isArray(raw)) return [];

  const result = [];
  for (let i = 0; i < raw.length && result.length < MAX_STICKERS; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;

    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `sticker-${i}`;
    const kind =
      typeof item.kind === 'string' && VALID_STICKER_IDS.has(item.kind)
        ? item.kind
        : 'star';
    const x =
      typeof item.x === 'number' && Number.isFinite(item.x)
        ? roundTo(clamp(item.x, 0, 100), 2)
        : 50;
    const y =
      typeof item.y === 'number' && Number.isFinite(item.y)
        ? roundTo(clamp(item.y, 0, 100), 2)
        : 50;
    const scale =
      typeof item.scale === 'number' && Number.isFinite(item.scale)
        ? roundTo(clamp(item.scale, 0.45, 2.4), 2)
        : 1;
    const tiltDeg =
      typeof item.tiltDeg === 'number' && Number.isFinite(item.tiltDeg)
        ? normalizeAngle180(item.tiltDeg)
        : 0;
    const color =
      typeof item.color === 'string' && item.color.trim()
        ? item.color.trim()
        : 'threadGold';

    result.push({ id, kind, x, y, scale, tiltDeg, color });
  }
  return result;
}

/**
 * Resolves a semantic color token (e.g. `'threadGold'`) or raw hex/CSS color
 * against a theme's color map, gently adjusting contrast when drawn over a
 * known background cloth color.
 *
 * @param {string | null | undefined} tokenOrHex
 * @param {Record<string, string> | null | undefined} colors
 * @param {{ backgroundHex?: string | null, minContrast?: number }} [options]
 * @returns {string}
 */
export function resolveScrapbookColor(tokenOrHex, colors, options = {}) {
  let resolved;
  if (
    tokenOrHex &&
    colors &&
    typeof colors[tokenOrHex] === 'string' &&
    colors[tokenOrHex].trim()
  ) {
    resolved = colors[tokenOrHex].trim();
  } else if (typeof tokenOrHex === 'string' && tokenOrHex.trim()) {
    resolved = tokenOrHex.trim();
  } else {
    resolved = colors?.thread ?? '#e8e0cf';
  }

  const backgroundHex = options.backgroundHex ?? colors?.cloth ?? null;
  const minContrast =
    typeof options.minContrast === 'number' ? options.minContrast : 3.4;

  if (backgroundHex) {
    return ensureVisibleInkColor(resolved, backgroundHex, minContrast);
  }
  return resolved;
}

function extractPaths(generator, drawable, fallbackStroke, fallbackWidth) {
  return generator.toPaths(drawable).map((info) => ({
    d: info.d,
    stroke: info.stroke || fallbackStroke,
    strokeWidth: info.strokeWidth || fallbackWidth,
    fill: info.fill && info.fill !== 'none' ? info.fill : 'none',
  }));
}

/**
 * Builds cozy hand-sketched Rough.js SVG paths centered at (0, 0) for any
 * sticker motif in `STICKER_LIBRARY`.
 *
 * @param {object} generator - A `rough.generator()` instance
 * @param {string} kind - Sticker ID from `STICKER_LIBRARY`
 * @param {{ size?: number, color?: string, accentColor?: string, seed?: number }} [options]
 */
export function buildStickerRoughPaths(
  generator,
  kind,
  { size = 28, color = '#d9b26a', accentColor = '#e8e0cf', seed = 1 } = {},
) {
  const r = size / 2;
  const baseStrokeWidth = Math.max(1.2, Number((size * 0.056).toFixed(2)));
  const opts = {
    seed,
    roughness: 1.1,
    bowing: 0.8,
    stroke: color,
    strokeWidth: baseStrokeWidth,
    disableMultiStroke: true,
  };

  const paths = [];
  const dots = [];
  const add = (drawable, stroke = color, width = baseStrokeWidth) => {
    paths.push(...extractPaths(generator, drawable, stroke, width));
  };

  switch (kind) {
    case 'crescent': {
      const outer = [
        [r * 0.25, -r * 0.82],
        [-r * 0.35, -r * 0.7],
        [-r * 0.72, -r * 0.2],
        [-r * 0.68, r * 0.38],
        [-r * 0.22, r * 0.78],
        [r * 0.36, r * 0.72],
        [r * 0.68, r * 0.4],
      ];
      const inner = [
        [r * 0.68, r * 0.4],
        [r * 0.14, r * 0.42],
        [-r * 0.16, r * 0.02],
        [-r * 0.04, -r * 0.45],
        [r * 0.25, -r * 0.82],
      ];
      add(
        generator.polygon([...outer, ...inner.slice(1, -1)], {
          ...opts,
          fill: color,
          fillStyle: 'hachure',
          hachureGap: Math.max(3, size * 0.14),
          fillWeight: baseStrokeWidth * 0.45,
        }),
      );
      break;
    }

    case 'heart': {
      const pts = [
        [0, r * 0.78],
        [-r * 0.68, r * 0.18],
        [-r * 0.82, -r * 0.34],
        [-r * 0.44, -r * 0.7],
        [0, -r * 0.34],
        [r * 0.44, -r * 0.7],
        [r * 0.82, -r * 0.34],
        [r * 0.68, r * 0.18],
      ];
      add(
        generator.polygon(pts, {
          ...opts,
          fill: color,
          fillStyle: 'hachure',
          hachureGap: Math.max(3, size * 0.14),
          fillWeight: baseStrokeWidth * 0.48,
        }),
      );
      break;
    }

    case 'leaf': {
      const blade = [
        [0, r * 0.62],
        [-r * 0.52, r * 0.16],
        [-r * 0.48, -r * 0.42],
        [0, -r * 0.84],
        [r * 0.48, -r * 0.42],
        [r * 0.52, r * 0.16],
      ];
      add(
        generator.polygon(blade, {
          ...opts,
          fill: color,
          fillStyle: 'hachure',
          hachureGap: Math.max(3.2, size * 0.15),
          fillWeight: baseStrokeWidth * 0.42,
        }),
      );
      add(
        generator.curve(
          [
            [-r * 0.06, r * 0.9],
            [0, r * 0.25],
            [0, -r * 0.74],
          ],
          { ...opts, seed: seed + 5, strokeWidth: baseStrokeWidth * 0.85 },
        ),
      );
      add(
        generator.line(0, r * 0.1, -r * 0.28, -r * 0.12, {
          ...opts,
          seed: seed + 9,
          strokeWidth: baseStrokeWidth * 0.7,
        }),
      );
      add(
        generator.line(0, -r * 0.16, r * 0.26, -r * 0.36, {
          ...opts,
          seed: seed + 13,
          strokeWidth: baseStrokeWidth * 0.7,
        }),
      );
      break;
    }

    case 'flower': {
      const petalCount = 5;
      for (let i = 0; i < petalCount; i += 1) {
        const angle = (i / petalCount) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(angle) * r * 0.48;
        const py = Math.sin(angle) * r * 0.48;
        add(
          generator.ellipse(px, py, r * 0.54, r * 0.46, {
            ...opts,
            seed: seed + i * 7,
            strokeWidth: baseStrokeWidth * 0.88,
          }),
        );
      }
      dots.push({
        cx: 0,
        cy: 0,
        r: Math.max(1.8, r * 0.22),
        fill: accentColor || color,
      });
      break;
    }

    case 'cloud': {
      const pts = [
        [-r * 0.76, r * 0.36],
        [-r * 0.84, r * 0.02],
        [-r * 0.5, -r * 0.2],
        [-r * 0.24, -r * 0.56],
        [r * 0.22, -r * 0.52],
        [r * 0.44, -r * 0.2],
        [r * 0.8, -r * 0.04],
        [r * 0.76, r * 0.36],
      ];
      add(generator.polygon(pts, opts));
      add(
        generator.line(-r * 0.56, r * 0.18, r * 0.48, r * 0.18, {
          ...opts,
          seed: seed + 11,
          strokeWidth: baseStrokeWidth * 0.65,
        }),
      );
      break;
    }

    case 'spark': {
      add(
        generator.line(0, -r * 0.88, 0, r * 0.88, {
          ...opts,
          seed: seed + 1,
        }),
      );
      add(
        generator.line(-r * 0.78, 0, r * 0.78, 0, {
          ...opts,
          seed: seed + 3,
        }),
      );
      add(
        generator.line(-r * 0.36, -r * 0.36, r * 0.36, r * 0.36, {
          ...opts,
          seed: seed + 7,
          strokeWidth: baseStrokeWidth * 0.75,
        }),
      );
      add(
        generator.line(r * 0.36, -r * 0.36, -r * 0.36, r * 0.36, {
          ...opts,
          seed: seed + 11,
          strokeWidth: baseStrokeWidth * 0.75,
        }),
      );
      dots.push({
        cx: r * 0.52,
        cy: -r * 0.52,
        r: Math.max(1.2, r * 0.1),
        fill: color,
      });
      break;
    }

    case 'mug': {
      const body = [
        [-r * 0.62, -r * 0.16],
        [r * 0.46, -r * 0.16],
        [r * 0.38, r * 0.74],
        [-r * 0.54, r * 0.74],
      ];
      add(
        generator.polygon(body, {
          ...opts,
          fill: color,
          fillStyle: 'hachure',
          hachureGap: Math.max(3.4, size * 0.16),
          fillWeight: baseStrokeWidth * 0.4,
        }),
      );
      add(
        generator.curve(
          [
            [r * 0.44, r * 0.02],
            [r * 0.84, r * 0.1],
            [r * 0.82, r * 0.5],
            [r * 0.4, r * 0.56],
          ],
          { ...opts, seed: seed + 5 },
        ),
      );
      add(
        generator.curve(
          [
            [-r * 0.28, -r * 0.32],
            [-r * 0.38, -r * 0.56],
            [-r * 0.18, -r * 0.82],
          ],
          {
            ...opts,
            seed: seed + 9,
            stroke: accentColor || color,
            strokeWidth: baseStrokeWidth * 0.8,
          },
        ),
      );
      add(
        generator.curve(
          [
            [r * 0.08, -r * 0.32],
            [r * 0.22, -r * 0.54],
            [r * 0.06, -r * 0.84],
          ],
          {
            ...opts,
            seed: seed + 13,
            stroke: accentColor || color,
            strokeWidth: baseStrokeWidth * 0.8,
          },
        ),
      );
      break;
    }

    case 'candy-cane': {
      add(
        generator.curve(
          [
            [-r * 0.34, -r * 0.36],
            [-r * 0.28, -r * 0.76],
            [r * 0.12, -r * 0.82],
            [r * 0.38, -r * 0.54],
            [r * 0.34, r * 0.82],
          ],
          {
            ...opts,
            strokeWidth: baseStrokeWidth * 1.45,
          },
        ),
      );
      add(
        generator.line(r * 0.2, -r * 0.2, r * 0.5, -r * 0.08, {
          ...opts,
          seed: seed + 5,
          stroke: accentColor || color,
          strokeWidth: baseStrokeWidth * 1.15,
        }),
      );
      add(
        generator.line(r * 0.2, r * 0.18, r * 0.5, r * 0.3, {
          ...opts,
          seed: seed + 7,
          stroke: accentColor || color,
          strokeWidth: baseStrokeWidth * 1.15,
        }),
      );
      add(
        generator.line(r * 0.2, r * 0.54, r * 0.5, r * 0.66, {
          ...opts,
          seed: seed + 9,
          stroke: accentColor || color,
          strokeWidth: baseStrokeWidth * 1.15,
        }),
      );
      break;
    }

    case 'bow': {
      const leftLoop = [
        [0, 0],
        [-r * 0.76, -r * 0.44],
        [-r * 0.82, r * 0.14],
        [-r * 0.24, r * 0.22],
      ];
      const rightLoop = [
        [0, 0],
        [r * 0.76, -r * 0.44],
        [r * 0.82, r * 0.14],
        [r * 0.24, r * 0.22],
      ];
      add(generator.polygon(leftLoop, opts));
      add(generator.polygon(rightLoop, { ...opts, seed: seed + 5 }));
      add(
        generator.curve(
          [
            [-r * 0.08, r * 0.1],
            [-r * 0.28, r * 0.52],
            [-r * 0.44, r * 0.76],
          ],
          { ...opts, seed: seed + 9 },
        ),
      );
      add(
        generator.curve(
          [
            [r * 0.08, r * 0.1],
            [r * 0.28, r * 0.52],
            [r * 0.44, r * 0.76],
          ],
          { ...opts, seed: seed + 13 },
        ),
      );
      dots.push({
        cx: 0,
        cy: 0.2,
        r: Math.max(1.8, r * 0.16),
        fill: color,
      });
      break;
    }

    case 'star':
    default: {
      const pts = [];
      const points = 5;
      const innerR = r * 0.42;
      for (let i = 0; i < points * 2; i += 1) {
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 0.88 : innerR;
        pts.push([Math.cos(angle) * rad, Math.sin(angle) * rad]);
      }
      add(
        generator.polygon(pts, {
          ...opts,
          fill: color,
          fillStyle: 'hachure',
          hachureGap: Math.max(3, size * 0.14),
          fillWeight: baseStrokeWidth * 0.46,
        }),
      );
      break;
    }
  }

  return { paths, dots };
}
