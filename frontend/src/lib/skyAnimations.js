import { buildStarfield, seededUnit } from './skyCraft.js';
import { buildDriftingPetalSpec } from './skyMotifs.js';

export const BACKGROUND_ANIMATION_OPTIONS = [
  { id: 'shooting-stars', label: 'Thread meteors' },
  { id: 'fireflies', label: 'Warm fireflies' },
  { id: 'drifting-petals', label: 'Breeze petals' },
  { id: 'soft-snow', label: 'Quiet snowfall' },
  { id: 'rain-threads', label: 'Raindrop threads' },
  { id: 'hearth-embers', label: 'Rising embers' },
  { id: 'floating-lanterns', label: 'Drifting lanterns' },
  { id: 'dandelion-seeds', label: 'Dandelion drift' },
  { id: 'tide-ripples', label: 'Stitch ripples' },
  { id: 'glimmer-motes', label: 'Sunlit dust motes' },
  { id: 'none', label: 'Still cloth' },
];

export const VALID_MOTION_IDS = new Set(
  BACKGROUND_ANIMATION_OPTIONS.map((item) => item.id),
);

const DEFAULT_MOTION_BY_AMBIENT = {
  'stitched-night-sky': 'shooting-stars',
  'pressed-botanicals': 'drifting-petals',
  'cocoa-hearth': 'hearth-embers',
  'paper-lanterns': 'floating-lanterns',
  'rainy-moss': 'rain-threads',
  'seaside-tide': 'tide-ripples',
  'tea-garden': 'drifting-petals',
  'storybook-clouds': 'dandelion-seeds',
  'meadow-moths': 'fireflies',
  'autumn-stitch': 'drifting-petals',
  'custom-canvas': 'glimmer-motes',
  none: 'none',
};

/**
 * Returns the natural default background animation for a given built-in
 * decoration kind.
 */
export function getDefaultMotionForAmbientKind(ambientKind) {
  return DEFAULT_MOTION_BY_AMBIENT[ambientKind] ?? 'none';
}

/**
 * Resolves the active background animation ID from a user override, theme
 * config, or inferred decoration default.
 */
export function resolveAmbientMotion(ambient, overrideMotion = null) {
  if (overrideMotion && VALID_MOTION_IDS.has(overrideMotion)) {
    return overrideMotion;
  }
  if (ambient?.motion && VALID_MOTION_IDS.has(ambient.motion)) {
    return ambient.motion;
  }
  if (!ambient) {
    return 'none';
  }
  if (ambient.kind === 'stitched-night-sky' && ambient.shootingStars === false) {
    return 'none';
  }
  return getDefaultMotionForAmbientKind(ambient.kind);
}

function getColumnBounds(safeW) {
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;
  return { colLeft, colRight };
}

function isInCenterColumn(x, y, colLeft, colRight, safeH) {
  return x > colLeft + 14 && x < colRight - 14 && y > 106 && y < safeH - 106;
}

function pickMarginX(safeW, colLeft, colRight, seed, salt) {
  const wide = safeW >= 640;
  if (!wide) {
    return Number((18 + seededUnit(seed, salt) * (safeW - 36)).toFixed(1));
  }
  const useLeft = seededUnit(seed, salt + 1) < 0.5;
  if (useLeft) {
    return Number((16 + seededUnit(seed, salt) * Math.max(40, colLeft - 24)).toFixed(1));
  }
  const rightSpan = Math.max(40, safeW - colRight - 24);
  return Number((colRight + 8 + seededUnit(seed, salt) * rightSpan).toFixed(1));
}

/**
 * Deterministically builds viewport-aware scene geometry for any of the 10
 * living background animations (plus `'none'`), calming opacity over the
 * central calendar column so day stars stay crisp.
 */
export function buildMotionScene(motionId, width, height, seed = 1) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const { colLeft, colRight } = getColumnBounds(safeW);

  switch (motionId) {
    case 'shooting-stars':
      return {
        kind: 'shooting-stars',
        starfield: buildStarfield(safeW, safeH, seed, 40),
      };

    case 'fireflies': {
      const fireflies = [];
      for (let i = 0; i < 18; i += 1) {
        const s = seed + i * 29 + 11;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((60 + seededUnit(s, 3) * (safeH - 120)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        const calm = inCenter ? 0.52 : 1;
        fireflies.push({
          id: `ff-${i}`,
          x,
          y,
          r: Number((1.9 + seededUnit(s, 4) * 1.5).toFixed(2)),
          dx: Number(((seededUnit(s, 5) - 0.5) * 46).toFixed(1)),
          dy: Number(((seededUnit(s, 6) - 0.5) * 38).toFixed(1)),
          durSec: Number((6.4 + seededUnit(s, 7) * 5.6).toFixed(2)),
          delaySec: Number((-seededUnit(s, 8) * 9).toFixed(2)),
          minOp: Number((0.12 * calm).toFixed(2)),
          maxOp: Number(((0.56 + seededUnit(s, 9) * 0.28) * calm).toFixed(2)),
          isAccent: i % 3 !== 0,
        });
      }
      return { kind: 'fireflies', fireflies };
    }

    case 'drifting-petals': {
      const motes = [];
      for (let i = 0; i < 26; i += 1) {
        const s = seed + i * 19 + 200;
        const x = Number((-40 + seededUnit(s, 1) * (safeW + 80)).toFixed(1));
        const y = Number((24 + seededUnit(s, 2) * (safeH - 48)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        const baseOp = Number(
          ((0.18 + seededUnit(s, 3) * 0.22) * (inCenter ? 0.5 : 1)).toFixed(2),
        );
        const isGoldMote = i % 3 === 1;
        motes.push({
          id: `pm-${i}`,
          x,
          y,
          size: Number((1.2 + seededUnit(s, 4) * 1.6).toFixed(2)),
          isGoldMote,
          isDash: !isGoldMote && i % 4 === 0,
          tiltDeg: Math.round((seededUnit(s, 5) - 0.5) * 120),
          opacity: baseOp,
          driftDx: Number(((seededUnit(s, 6) - 0.5) * 18).toFixed(1)),
          driftDurSec: Number((6.0 + seededUnit(s, 7) * 5.6).toFixed(2)),
          driftDelaySec: Number((-seededUnit(s, 8) * 9).toFixed(2)),
        });
      }
      return { kind: 'drifting-petals', motes };
    }

    case 'soft-snow': {
      const flakes = [];
      for (let i = 0; i < 34; i += 1) {
        const s = seed + i * 23 + 300;
        const x = Number((-40 + seededUnit(s, 1) * (safeW + 80)).toFixed(1));
        const y = Number((20 + seededUnit(s, 2) * (safeH - 40)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        const isCross = seededUnit(s, 3) > 0.72;
        flakes.push({
          id: `sn-${i}`,
          x,
          y,
          isCross,
          size: Number(
            ((isCross ? 2.5 : 1.15) + seededUnit(s, 4) * (isCross ? 1.4 : 0.95)).toFixed(2),
          ),
          tiltDeg: Math.round((seededUnit(s, 5) - 0.5) * 44),
          opacity: Number(
            ((0.2 + seededUnit(s, 6) * 0.24) * (inCenter ? 0.5 : 1)).toFixed(2),
          ),
          driftDx: Number(((seededUnit(s, 7) - 0.5) * 20).toFixed(1)),
          driftDy: Number((10 + seededUnit(s, 8) * 16).toFixed(1)),
          driftDurSec: Number((6.4 + seededUnit(s, 9) * 5.8).toFixed(2)),
          driftDelaySec: Number((-seededUnit(s, 10) * 10).toFixed(2)),
        });
      }
      return { kind: 'soft-snow', flakes };
    }

    case 'rain-threads': {
      const drops = [];
      for (let i = 0; i < 22; i += 1) {
        const s = seed + i * 31 + 400;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((-20 + seededUnit(s, 3) * (safeH * 0.85)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        drops.push({
          id: `rn-${i}`,
          x,
          y,
          len: Number((18 + seededUnit(s, 4) * 26).toFixed(1)),
          opacity: Number(((0.18 + seededUnit(s, 5) * 0.22) * (inCenter ? 0.45 : 1)).toFixed(2)),
          fallDy: Number((70 + seededUnit(s, 6) * 55).toFixed(1)),
          durSec: Number((2.4 + seededUnit(s, 7) * 2.1).toFixed(2)),
          delaySec: Number((-seededUnit(s, 8) * 4.5).toFixed(2)),
        });
      }
      const ripples = [];
      for (let i = 0; i < 6; i += 1) {
        const s = seed + i * 43 + 450;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((safeH * (0.58 + seededUnit(s, 3) * 0.34)).toFixed(1));
        ripples.push({
          id: `rp-${i}`,
          x,
          y,
          r: Number((10 + seededUnit(s, 4) * 12).toFixed(1)),
          durSec: Number((4.8 + seededUnit(s, 5) * 3.2).toFixed(2)),
          delaySec: Number((-seededUnit(s, 6) * 6).toFixed(2)),
          opacity: Number((0.24 + seededUnit(s, 7) * 0.16).toFixed(2)),
        });
      }
      return { kind: 'rain-threads', drops, ripples };
    }

    case 'hearth-embers': {
      const embers = [];
      for (let i = 0; i < 24; i += 1) {
        const s = seed + i * 37 + 500;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((safeH * (0.25 + seededUnit(s, 3) * 0.72)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        embers.push({
          id: `em-${i}`,
          x,
          y,
          r: Number((1.3 + seededUnit(s, 4) * 1.6).toFixed(2)),
          isAccent: i % 2 === 0,
          opacity: Number(
            ((0.26 + seededUnit(s, 5) * 0.32) * (inCenter ? 0.5 : 1)).toFixed(2),
          ),
          riseDy: Number((42 + seededUnit(s, 6) * 58).toFixed(1)),
          swayDx: Number(((seededUnit(s, 7) - 0.5) * 24).toFixed(1)),
          durSec: Number((4.8 + seededUnit(s, 8) * 4.4).toFixed(2)),
          delaySec: Number((-seededUnit(s, 9) * 8).toFixed(2)),
        });
      }
      const wisps = [];
      for (let i = 0; i < 5; i += 1) {
        const s = seed + i * 53 + 560;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((safeH * (0.42 + seededUnit(s, 3) * 0.45)).toFixed(1));
        wisps.push({
          id: `ws-${i}`,
          x,
          y,
          pts: [
            [0, 0],
            [-6 + seededUnit(s, 4) * 12, -14],
            [6 - seededUnit(s, 5) * 12, -28],
            [-4 + seededUnit(s, 6) * 8, -42],
          ],
          durSec: Number((5.8 + seededUnit(s, 7) * 3.4).toFixed(2)),
          delaySec: Number((-seededUnit(s, 8) * 7).toFixed(2)),
          opacity: Number((0.2 + seededUnit(s, 9) * 0.16).toFixed(2)),
        });
      }
      return { kind: 'hearth-embers', embers, wisps };
    }

    case 'floating-lanterns': {
      const lanterns = [];
      for (let i = 0; i < 7; i += 1) {
        const s = seed + i * 61 + 600;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((safeH * (0.28 + seededUnit(s, 3) * 0.65)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        const scale = 0.78 + seededUnit(s, 4) * 0.48;
        lanterns.push({
          id: `lt-${i}`,
          x,
          y,
          w: Number((14 * scale).toFixed(1)),
          h: Number((18 * scale).toFixed(1)),
          tiltDeg: Math.round((seededUnit(s, 5) - 0.5) * 16),
          riseDy: Number((58 + seededUnit(s, 6) * 64).toFixed(1)),
          swayDx: Number(((seededUnit(s, 7) - 0.5) * 28).toFixed(1)),
          durSec: Number((11 + seededUnit(s, 8) * 7).toFixed(2)),
          delaySec: Number((-seededUnit(s, 9) * 14).toFixed(2)),
          opacity: Number(((0.3 + seededUnit(s, 10) * 0.22) * (inCenter ? 0.5 : 1)).toFixed(2)),
          seed: s,
        });
      }
      return { kind: 'floating-lanterns', lanterns };
    }

    case 'dandelion-seeds': {
      const seeds = [];
      for (let i = 0; i < 12; i += 1) {
        const s = seed + i * 47 + 700;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((60 + seededUnit(s, 3) * (safeH - 120)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        seeds.push({
          id: `dd-${i}`,
          x,
          y,
          size: Number((5.2 + seededUnit(s, 4) * 3.4).toFixed(1)),
          tiltDeg: Math.round((seededUnit(s, 5) - 0.5) * 60),
          driftDx: Number(((seededUnit(s, 6) > 0.35 ? 1 : -1) * (24 + seededUnit(s, 7) * 34)).toFixed(1)),
          driftDy: Number(((seededUnit(s, 8) - 0.6) * 30).toFixed(1)),
          durSec: Number((8.4 + seededUnit(s, 9) * 6.2).toFixed(2)),
          delaySec: Number((-seededUnit(s, 10) * 10).toFixed(2)),
          opacity: Number(((0.24 + seededUnit(s, 11) * 0.22) * (inCenter ? 0.52 : 1)).toFixed(2)),
          seed: s,
        });
      }
      return { kind: 'dandelion-seeds', seeds };
    }

    case 'tide-ripples': {
      const rings = [];
      for (let i = 0; i < 8; i += 1) {
        const s = seed + i * 41 + 800;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((90 + seededUnit(s, 3) * (safeH - 180)).toFixed(1));
        const rx = Number((14 + seededUnit(s, 4) * 18).toFixed(1));
        rings.push({
          id: `tr-${i}`,
          x,
          y,
          rx,
          ry: Number((rx * 0.44).toFixed(1)),
          durSec: Number((6.5 + seededUnit(s, 5) * 4.5).toFixed(2)),
          delaySec: Number((-seededUnit(s, 6) * 9).toFixed(2)),
          opacity: Number((0.22 + seededUnit(s, 7) * 0.16).toFixed(2)),
        });
      }
      const dashes = [];
      for (let i = 0; i < 16; i += 1) {
        const s = seed + i * 27 + 850;
        const x = pickMarginX(safeW, colLeft, colRight, s, 1);
        const y = Number((60 + seededUnit(s, 3) * (safeH - 120)).toFixed(1));
        dashes.push({
          id: `td-${i}`,
          x,
          y,
          len: Number((18 + seededUnit(s, 4) * 26).toFixed(1)),
          dx: Number((10 + seededUnit(s, 5) * 14).toFixed(1)),
          durSec: Number((5.2 + seededUnit(s, 6) * 4.2).toFixed(2)),
          delaySec: Number((-seededUnit(s, 7) * 8).toFixed(2)),
          opacity: Number((0.18 + seededUnit(s, 8) * 0.16).toFixed(2)),
        });
      }
      return { kind: 'tide-ripples', rings, dashes };
    }

    case 'glimmer-motes': {
      const motes = [];
      for (let i = 0; i < 26; i += 1) {
        const s = seed + i * 17 + 900;
        const x = Number((-32 + seededUnit(s, 1) * (safeW + 64)).toFixed(1));
        const y = Number((28 + seededUnit(s, 2) * (safeH - 56)).toFixed(1));
        const inCenter = isInCenterColumn(x, y, colLeft, colRight, safeH);
        const isStar = i % 5 === 0;
        motes.push({
          id: `gm-${i}`,
          x,
          y,
          size: Number(((isStar ? 3.2 : 1.2) + seededUnit(s, 3) * 1.8).toFixed(2)),
          isStar,
          isAccent: i % 3 !== 0,
          opacity: Number(
            ((0.2 + seededUnit(s, 4) * 0.28) * (inCenter ? 0.52 : 1)).toFixed(2),
          ),
          driftDy: Number((6 + seededUnit(s, 5) * 12).toFixed(1)),
          durSec: Number((5.5 + seededUnit(s, 6) * 5.2).toFixed(2)),
          delaySec: Number((-seededUnit(s, 7) * 8).toFixed(2)),
        });
      }
      return { kind: 'glimmer-motes', motes };
    }

    case 'none':
    default:
      return { kind: 'none' };
  }
}

/**
 * Generates an occasional hero gliding motion event for animations that benefit
 * from periodic sweeps across the cloth.
 */
export function buildPeriodicMotionEvent(motionId, width, height, seed) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);

  if (motionId === 'drifting-petals') {
    return { kind: 'petal', ...buildDriftingPetalSpec(safeW, safeH, seed) };
  }

  if (motionId === 'dandelion-seeds') {
    const spec = buildDriftingPetalSpec(safeW, safeH, seed);
    return {
      kind: 'dandelion',
      ...spec,
      size: Number((7.5 + seededUnit(seed, 8) * 3.5).toFixed(1)),
    };
  }

  if (motionId === 'hearth-embers') {
    const startX = Math.round(safeW * (0.14 + seededUnit(seed, 1) * 0.72));
    const startY = Math.round(safeH * (0.68 + seededUnit(seed, 2) * 0.24));
    const drift = (seededUnit(seed, 3) - 0.5) * 120;
    const endX = Math.round(startX + drift);
    const endY = Math.round(startY - safeH * (0.28 + seededUnit(seed, 4) * 0.2));
    const durationMs = Math.round(4600 + seededUnit(seed, 5) * 2200);
    return {
      kind: 'ember-arc',
      seed,
      startX,
      startY,
      endX,
      endY,
      durationMs,
    };
  }

  return null;
}
