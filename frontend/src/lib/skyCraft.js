const SYNODIC_MONTH_MS = 29.53058867 * 86400000;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

/**
 * Deterministic unit PRNG returning a float in [0, 1).
 *
 * @param {number} seed
 * @param {number} offset
 * @returns {number}
 */
export function seededUnit(seed, offset = 0) {
  const value = Math.sin(seed * 12.9898 + offset * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * Computes approximate lunar phase metrics for a given Date.
 *
 * @param {Date} date
 * @returns {{
 *   phase: number,
 *   illumination: number,
 *   waxing: boolean,
 *   name: 'new' | 'waxing-crescent' | 'first-quarter' | 'waxing-gibbous' | 'full' | 'waning-gibbous' | 'last-quarter' | 'waning-crescent',
 * }}
 */
export function getMoonPhase(date) {
  const timeMs = date instanceof Date ? date.getTime() : Date.UTC(2026, 0, 15);
  const cycles = (timeMs - NEW_MOON_EPOCH_MS) / SYNODIC_MONTH_MS;
  const phase = ((cycles % 1) + 1) % 1;
  const illumination = Number(((1 - Math.cos(2 * Math.PI * phase)) / 2).toFixed(4));
  const waxing = phase < 0.5;

  let name;
  if (phase < 0.04 || phase >= 0.96) {
    name = 'new';
  } else if (phase < 0.21) {
    name = 'waxing-crescent';
  } else if (phase < 0.29) {
    name = 'first-quarter';
  } else if (phase < 0.46) {
    name = 'waxing-gibbous';
  } else if (phase < 0.54) {
    name = 'full';
  } else if (phase < 0.71) {
    name = 'waning-gibbous';
  } else if (phase < 0.79) {
    name = 'last-quarter';
  } else {
    name = 'waning-crescent';
  }

  return { phase, illumination, waxing, name };
}

/**
 * Picks a representative evening Date for the viewed month (using today's exact
 * keepsake night when viewing the current month, or the 15th for past months).
 *
 * @param {string} monthKey
 * @param {{ monthKey?: string, year: number, month: number, day: number } | null | undefined} today
 * @returns {Date}
 */
export function getMoonDateForMonth(monthKey, today) {
  if (today && monthKey === today.monthKey) {
    return new Date(today.year, today.month - 1, today.day, 21, 0, 0);
  }
  const [yearStr, monthStr] = String(monthKey || '2026-12').split('-');
  const year = Number(yearStr) || 2026;
  const month = Number(monthStr) || 12;
  return new Date(year, month - 1, 15, 21, 0, 0);
}

/**
 * Builds a closed polygon approximating the illuminated lunar disc for `phase`
 * in [0, 1). Returns `null` when virtually new so callers draw only faint earthshine.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number} phase
 * @param {number} [steps]
 * @returns {Array<[number, number]> | null}
 */
export function buildMoonLitPolygon(cx, cy, radius, phase, steps = 16) {
  const normalizedPhase = ((phase % 1) + 1) % 1;
  const illumination = (1 - Math.cos(2 * Math.PI * normalizedPhase)) / 2;

  if (illumination <= 0.04) {
    return null;
  }

  if (illumination >= 0.96) {
    const circlePts = [];
    const count = 24;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      circlePts.push([
        Number((cx + Math.cos(a) * radius).toFixed(2)),
        Number((cy + Math.sin(a) * radius).toFixed(2)),
      ]);
    }
    return circlePts;
  }

  const waxing = normalizedPhase < 0.5;
  const outerSign = waxing ? 1 : -1;
  const terminatorFactor = outerSign * Math.cos(2 * Math.PI * normalizedPhase);
  const points = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = -Math.PI / 2 + (i / steps) * Math.PI;
    points.push([
      Number((cx + outerSign * Math.cos(t) * radius).toFixed(2)),
      Number((cy + Math.sin(t) * radius).toFixed(2)),
    ]);
  }

  for (let i = steps - 1; i >= 1; i -= 1) {
    const t = -Math.PI / 2 + (i / steps) * Math.PI;
    points.push([
      Number((cx + terminatorFactor * Math.cos(t) * radius).toFixed(2)),
      Number((cy + Math.sin(t) * radius).toFixed(2)),
    ]);
  }

  return points;
}

export const CONSTELLATION_TEMPLATES = [
  {
    id: 'cassiopeia',
    nodes: [
      [-40, -14, 'anchor'],
      [-18, 14, 'mid'],
      [4, -8, 'anchor'],
      [24, 20, 'mid'],
      [44, -4, 'anchor'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    id: 'orion-belt',
    nodes: [
      [-34, -36, 'anchor'],
      [26, -30, 'mid'],
      [-16, -2, 'anchor'],
      [2, 2, 'anchor'],
      [20, 6, 'anchor'],
      [-26, 36, 'mid'],
      [32, 32, 'anchor'],
    ],
    edges: [
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [4, 6],
    ],
  },
  {
    id: 'dipper',
    nodes: [
      [-42, -16, 'anchor'],
      [-18, -24, 'mid'],
      [4, -12, 'mid'],
      [22, -22, 'anchor'],
      [40, -4, 'mid'],
      [30, 16, 'anchor'],
      [10, 8, 'dim'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 2],
    ],
  },
  {
    id: 'lyra',
    nodes: [
      [-18, -28, 'anchor'],
      [-4, -10, 'mid'],
      [14, -6, 'dim'],
      [20, 18, 'mid'],
      [2, 24, 'anchor'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  {
    id: 'cygnus',
    nodes: [
      [0, -32, 'anchor'],
      [0, -4, 'anchor'],
      [2, 32, 'mid'],
      [-28, 4, 'mid'],
      [28, -8, 'anchor'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4],
    ],
  },
  {
    id: 'corona',
    nodes: [
      [-34, -4, 'mid'],
      [-20, 14, 'dim'],
      [0, 18, 'anchor'],
      [20, 12, 'mid'],
      [32, -8, 'anchor'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    id: 'draco',
    nodes: [
      [-36, 18, 'dim'],
      [-18, 4, 'mid'],
      [-4, 16, 'mid'],
      [16, -4, 'anchor'],
      [34, -18, 'anchor'],
      [22, -32, 'dim'],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 3],
    ],
  },
  {
    id: 'cepheus',
    nodes: [
      [0, -32, 'anchor'],
      [-24, -4, 'mid'],
      [24, -6, 'mid'],
      [-20, 26, 'dim'],
      [22, 24, 'anchor'],
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
  },
];

/**
 * Computes safe screen-edge and background constellation anchor zones across
 * the full viewport while framing the centered 460px keepsake column cleanly.
 *
 * @param {number} width
 * @param {number} height
 */
export function getConstellationZones(width, height) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;

  if (safeW < 680) {
    return [
      { id: 'mobile-top-left', x: safeW * 0.2, y: safeH * 0.25, isHero: true },
      { id: 'mobile-mid-right', x: safeW * 0.82, y: safeH * 0.44, isHero: false },
      { id: 'mobile-low-left', x: safeW * 0.18, y: safeH * 0.69, isHero: false },
      { id: 'mobile-low-right', x: safeW * 0.8, y: safeH * 0.8, isHero: false },
    ];
  }

  const leftMarginMid = Math.max(66, colLeft * 0.5);
  const rightMarginMid = Math.min(safeW - 66, colRight + (safeW - colRight) * 0.5);

  return [
    { id: 'desk-left-top', x: leftMarginMid * 0.92, y: safeH * 0.2, isHero: true },
    { id: 'desk-left-mid', x: leftMarginMid * 1.04, y: safeH * 0.52, isHero: false },
    { id: 'desk-left-bot', x: leftMarginMid * 0.9, y: safeH * 0.8, isHero: false },
    { id: 'desk-right-top', x: rightMarginMid, y: safeH * 0.24, isHero: false },
    { id: 'desk-right-mid', x: rightMarginMid * 0.98, y: safeH * 0.56, isHero: true },
    { id: 'desk-right-bot', x: rightMarginMid, y: safeH * 0.82, isHero: false },
  ];
}

/**
 * Generates rotated, organic cloth-space coordinates and staggered stitch
 * lifecycle timings for one constellation slot.
 */
export function buildConstellationInstance({
  template,
  zone,
  seed,
  scaleMultiplier = 1,
  minOp = 0.16,
  maxOp = 0.38,
  cycleSec = 30,
  initialDelaySec = 0,
  instanceId,
}) {
  const rotationRad = ((seededUnit(seed, 1) - 0.5) * 36 * Math.PI) / 180;
  const cosR = Math.cos(rotationRad);
  const sinR = Math.sin(rotationRad);
  const shiftX = (seededUnit(seed, 2) - 0.5) * 38;
  const shiftY = (seededUnit(seed, 3) - 0.5) * 36;
  const scale =
    Number(
      ((zone.isHero ? 1.05 : 0.82 + seededUnit(seed, 4) * 0.24) * scaleMultiplier).toFixed(2),
    );

  const nodes = template.nodes.map(([dx, dy, weight], idx) => {
    const rx = dx * cosR - dy * sinR;
    const ry = dx * sinR + dy * cosR;
    const jx = (seededUnit(seed, 20 + idx * 2) - 0.5) * 4;
    const jy = (seededUnit(seed, 21 + idx * 2) - 0.5) * 4;
    return {
      x: Number((zone.x + shiftX + rx * scale + jx).toFixed(1)),
      y: Number((zone.y + shiftY + ry * scale + jy).toFixed(1)),
      weight,
      seed: Math.round(seed + idx * 19),
      twinkleDurSec: Number((5.2 + seededUnit(seed, 50 + idx) * 6.5).toFixed(2)),
      twinkleDelaySec: Number((-seededUnit(seed, 70 + idx) * 9).toFixed(2)),
    };
  });

  const edges = template.edges.map(([fromIdx, toIdx], idx) => ({
    index: idx,
    from: nodes[fromIdx],
    to: nodes[toIdx],
  }));

  const opacityFactor = zone.isHero ? 1 : 0.42 + seededUnit(seed, 8) * 0.44;
  const baseOpacity = Number((minOp + opacityFactor * (maxOp - minOp)).toFixed(2));
  const strokeWidth = Number((zone.isHero ? 1.05 : 0.85).toFixed(2));
  const lifeDurSec = Math.max(
    18,
    Math.round(cycleSec * (0.88 + seededUnit(seed, 11) * 0.28)),
  );

  return {
    instanceId,
    templateId: template.id,
    nodes,
    edges,
    baseOpacity,
    strokeWidth,
    isHero: Boolean(zone.isHero),
    lifeDurSec,
    initialDelaySec: Number(initialDelaySec.toFixed(2)),
  };
}

const STARFIELD_COLOR_TOKENS = ['threadSoft', 'thread', 'threadGold'];

/**
 * Generates multi-depth background star stitches (distant dots + mid cross-stitches)
 * with horizontal parallax bleed and calmer contrast behind the calendar center.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} seed
 * @param {number} count
 */
export function buildStarfield(width, height, seed, count) {
  const safeCount = Math.max(0, Math.round(count));
  const safeW = Math.max(320, width);
  const safeH = Math.max(480, height);
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;

  const far = [];
  const mid = [];

  for (let i = 0; i < safeCount; i += 1) {
    const x = Number((-48 + seededUnit(seed, i * 11 + 1) * (safeW + 96)).toFixed(1));
    const y = Number((18 + seededUnit(seed, i * 11 + 2) * (safeH - 36)).toFixed(1));
    const inCenterBand =
      x > colLeft + 16 && x < colRight - 16 && y > 110 && y < safeH - 110;
    const calmFactor = inCenterBand ? 0.55 : 1;

    const minOpacity = Number(
      ((0.1 + seededUnit(seed, i * 11 + 3) * 0.14) * calmFactor).toFixed(2),
    );
    const maxOpacity = Number(
      Math.min(
        0.72,
        minOpacity + (0.18 + seededUnit(seed, i * 11 + 4) * 0.24) * calmFactor,
      ).toFixed(2),
    );
    const twinkleDurSec = Number((5 + seededUnit(seed, i * 11 + 5) * 9).toFixed(2));
    const twinkleDelaySec = Number((-seededUnit(seed, i * 11 + 6) * 12).toFixed(2));

    const isMid = seededUnit(seed, i * 11 + 7) >= 0.7;
    if (isMid) {
      mid.push({
        id: `mid-${i}`,
        x,
        y,
        arm: Number((2.2 + seededUnit(seed, i * 11 + 8) * 1.4).toFixed(2)),
        tiltDeg: Math.round((seededUnit(seed, i * 11 + 9) - 0.5) * 44),
        colorToken: STARFIELD_COLOR_TOKENS[i % STARFIELD_COLOR_TOKENS.length],
        minOpacity,
        maxOpacity,
        twinkleDurSec,
        twinkleDelaySec,
      });
    } else {
      far.push({
        id: `far-${i}`,
        x,
        y,
        r: Number((0.7 + seededUnit(seed, i * 11 + 8) * 0.55).toFixed(2)),
        minOpacity,
        maxOpacity,
        twinkleDurSec,
        twinkleDelaySec,
      });
    }
  }

  return { far, mid };
}

/**
 * Connects nearby saved stars in a month using an airy degree-capped minimum
 * spanning forest so personal memories link like constellations without clutter.
 *
 * @param {Array<{ day: number, col: number, row: number, x: number, y: number, seed: number }>} points
 * @param {number} [maxGridDist]
 */
export function buildPersonalConstellationEdges(points, maxGridDist = 2.75) {
  if (!Array.isArray(points) || points.length < 2) {
    return [];
  }

  const allPairs = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i];
      const b = points[j];
      const gridDist = Math.hypot(b.col - a.col, b.row - a.row);
      allPairs.push({ i, j, gridDist, dayGap: Math.abs(a.day - b.day) });
    }
  }

  const sortPairs = (list) =>
    [...list].sort((p, q) =>
      p.gridDist !== q.gridDist ? p.gridDist - q.gridDist : p.dayGap - q.dayGap,
    );

  let candidates = sortPairs(allPairs.filter((pair) => pair.gridDist <= maxGridDist));
  if (candidates.length === 0) {
    candidates = sortPairs(allPairs.filter((pair) => pair.gridDist <= 3.5));
  }

  const parent = points.map((_, idx) => idx);
  const degree = points.map(() => 0);
  const find = (node) => {
    let cur = node;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };

  const edges = [];
  for (const pair of candidates) {
    if (degree[pair.i] >= 3 || degree[pair.j] >= 3) continue;
    const rootA = find(pair.i);
    const rootB = find(pair.j);
    if (rootA === rootB) continue;

    parent[rootB] = rootA;
    degree[pair.i] += 1;
    degree[pair.j] += 1;

    const from = points[pair.i];
    const to = points[pair.j];
    edges.push({
      id: `${from.day}-${to.day}`,
      from,
      to,
      seed: from.seed + to.seed,
    });
  }

  return edges;
}
