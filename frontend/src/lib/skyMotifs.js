import { seededUnit } from './skyCraft.js';

const BOTANICAL_KINDS = [
  'fern',
  'olive-sprig',
  'meadow-stem',
  'eucalyptus',
  'wild-berry-twig',
];

const COCOA_MOTIF_KINDS = [
  'candy-cane',
  'peppermint-sweet',
  'cinnamon-bundle',
  'spice-star',
];

/**
 * Generates non-symmetric margin anchor zones so organic illustrations never
 * feel mirrored or stamped into a rigid grid on mobile or desktop.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} seed
 */
export function getAsymmetricMotifZones(width, height, seed = 1) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;

  if (safeW < 680) {
    const raw = [
      { id: 'mob-a', x: safeW * 0.14, y: safeH * 0.18, scaleBase: 1.12, isHero: true },
      { id: 'mob-b', x: safeW * 0.87, y: safeH * 0.35, scaleBase: 0.78, isHero: false },
      { id: 'mob-c', x: safeW * 0.11, y: safeH * 0.56, scaleBase: 0.94, isHero: false },
      { id: 'mob-d', x: safeW * 0.84, y: safeH * 0.74, scaleBase: 1.06, isHero: true },
      { id: 'mob-e', x: safeW * 0.24, y: safeH * 0.88, scaleBase: 0.72, isHero: false },
    ];
    return raw.map((z, idx) => ({
      ...z,
      x: Number((z.x + (seededUnit(seed, idx * 7 + 1) - 0.5) * 20).toFixed(1)),
      y: Number((z.y + (seededUnit(seed, idx * 7 + 2) - 0.5) * 22).toFixed(1)),
      scale: Number((z.scaleBase + (seededUnit(seed, idx * 7 + 3) - 0.5) * 0.12).toFixed(2)),
    }));
  }

  const leftSpan = Math.max(88, colLeft);
  const rightSpan = Math.max(88, safeW - colRight);
  const raw = [
    { id: 'desk-l1', x: leftSpan * 0.34, y: safeH * 0.15, scaleBase: 1.18, isHero: true },
    { id: 'desk-l2', x: leftSpan * 0.68, y: safeH * 0.46, scaleBase: 0.8, isHero: false },
    { id: 'desk-l3', x: leftSpan * 0.28, y: safeH * 0.85, scaleBase: 0.96, isHero: false },
    { id: 'desk-r1', x: colRight + rightSpan * 0.62, y: safeH * 0.32, scaleBase: 0.88, isHero: false },
    { id: 'desk-r2', x: colRight + rightSpan * 0.36, y: safeH * 0.64, scaleBase: 1.2, isHero: true },
    { id: 'desk-r3', x: colRight + rightSpan * 0.7, y: safeH * 0.89, scaleBase: 0.76, isHero: false },
  ];

  return raw.map((z, idx) => ({
    ...z,
    x: Number((z.x + (seededUnit(seed, idx * 9 + 1) - 0.5) * 26).toFixed(1)),
    y: Number((z.y + (seededUnit(seed, idx * 9 + 2) - 0.5) * 28).toFixed(1)),
    scale: Number((z.scaleBase + (seededUnit(seed, idx * 9 + 3) - 0.5) * 0.12).toFixed(2)),
  }));
}

function buildLeafBlade(bx, by, angleRad, length, width) {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const nx = -sinA;
  const ny = cosA;

  const mid1 = 0.36;
  const mid2 = 0.68;

  return [
    [Number(bx.toFixed(1)), Number(by.toFixed(1))],
    [
      Number((bx + cosA * length * mid1 + nx * width * 0.55).toFixed(1)),
      Number((by + sinA * length * mid1 + ny * width * 0.55).toFixed(1)),
    ],
    [
      Number((bx + cosA * length * mid2 + nx * width * 0.34).toFixed(1)),
      Number((by + sinA * length * mid2 + ny * width * 0.34).toFixed(1)),
    ],
    [
      Number((bx + cosA * length).toFixed(1)),
      Number((by + sinA * length).toFixed(1)),
    ],
    [
      Number((bx + cosA * length * mid2 - nx * width * 0.34).toFixed(1)),
      Number((by + sinA * length * mid2 - ny * width * 0.34).toFixed(1)),
    ],
    [
      Number((bx + cosA * length * mid1 - nx * width * 0.55).toFixed(1)),
      Number((by + sinA * length * mid1 - ny * width * 0.55).toFixed(1)),
    ],
  ];
}

function buildBotanicalTemplate(kind, scale, seed, flipX = 1) {
  const stemPts = [];
  const steps = 6;
  const height = 82 * scale;
  const curveAmp = (0.4 + seededUnit(seed, 1) * 0.6) * 18 * scale * flipX;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.sin(t * Math.PI * 0.9) * curveAmp;
    const y = height * 0.5 - t * height;
    stemPts.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
  }

  const leaves = [];
  const berries = [];
  const pairCount =
    kind === 'fern' ? 5 : kind === 'olive-sprig' ? 4 : kind === 'wild-berry-twig' ? 3 : 3;

  for (let p = 0; p < pairCount; p += 1) {
    const frac = 0.2 + (p / Math.max(1, pairCount - 1)) * 0.64;
    const idx = Math.min(stemPts.length - 1, Math.round(frac * (stemPts.length - 1)));
    const [sx, sy] = stemPts[idx];
    const sizeTaper = 1 - p * 0.14;

    if (kind === 'wild-berry-twig') {
      const side = (p % 2 === 0 ? 1 : -1) * flipX;
      const branchLen = 14 * scale * sizeTaper;
      const angle = -Math.PI / 2 + side * (0.68 + (seededUnit(seed, p * 5) - 0.5) * 0.2);
      const bx = sx + Math.cos(angle) * branchLen;
      const by = sy + Math.sin(angle) * branchLen;
      berries.push({
        x: Number(bx.toFixed(1)),
        y: Number(by.toFixed(1)),
        r: Number((2.4 * scale).toFixed(1)),
        stem: [
          [sx, sy],
          [Number(bx.toFixed(1)), Number(by.toFixed(1))],
        ],
      });
      leaves.push({
        pts: buildLeafBlade(sx, sy, -Math.PI / 2 - side * 0.85, 13 * scale, 5.2 * scale),
        filled: true,
      });
      continue;
    }

    const leafLen =
      (kind === 'eucalyptus' ? 14.5 : kind === 'fern' ? 17 : 20) * scale * sizeTaper;
    const leafWid =
      (kind === 'eucalyptus' ? 10.5 : kind === 'olive-sprig' ? 6.5 : 5.5) * scale * sizeTaper;

    for (const side of [-1, 1]) {
      if (kind === 'meadow-stem' && p === 0 && side === 1) continue;
      if (seededUnit(seed, p * 11 + side) > 0.92 && p > 0) continue; // organic asymmetry
      const angle =
        -Math.PI / 2 +
        side * flipX * (0.72 + (seededUnit(seed, p * 7 + side) - 0.5) * 0.22);
      leaves.push({
        pts: buildLeafBlade(sx, sy, angle, leafLen, leafWid),
        filled: (p + (side > 0 ? 1 : 0)) % 2 === 0,
      });
    }
  }

  const [tx, ty] = stemPts[stemPts.length - 1];
  if (kind === 'wild-berry-twig') {
    berries.push({
      x: Number((tx + 2 * flipX).toFixed(1)),
      y: Number((ty - 4 * scale).toFixed(1)),
      r: Number((2.6 * scale).toFixed(1)),
      stem: [
        [tx, ty],
        [Number((tx + 2 * flipX).toFixed(1)), Number((ty - 4 * scale).toFixed(1))],
      ],
    });
  } else {
    leaves.push({
      pts: buildLeafBlade(
        tx,
        ty,
        -Math.PI / 2 + (seededUnit(seed, 41) - 0.5) * 0.28,
        11.5 * scale,
        5.2 * scale,
      ),
      filled: true,
    });
  }

  return { stemPts, leaves, berries };
}

const MOTIF_INITIAL_PHASE = [0.42, 0.08, 0.71, 0.28, 0.57, 0.16];

/**
 * Generates deterministic asymmetric pressed-botanical illustrations, swaying
 * blossom emblem, and gently breathing sun-motes framing the calendar.
 */
export function buildBotanicalScene(
  width,
  height,
  monthSeed,
  ambient = {},
  slotCycles = null,
) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;

  const zones = getAsymmetricMotifZones(safeW, safeH, monthSeed);
  const minOp = ambient.constellationOpacityMin ?? 0.28;
  const maxOp = ambient.constellationOpacityMax ?? 0.48;
  const scaleMult = safeW >= 900 ? 1.1 : 0.88;

  const botanicals = zones.map((zone, idx) => {
    const cycle = slotCycles?.[idx] ?? {
      templateIdx: Math.abs(monthSeed) + idx * 2,
      generation: 0,
    };
    const seed = monthSeed + idx * 149 + cycle.generation * 397 + 17;
    const kind =
      BOTANICAL_KINDS[Math.abs(cycle.templateIdx) % BOTANICAL_KINDS.length];
    const flipX = seededUnit(seed, 9) > 0.5 ? 1 : -1;
    const scale = Number((zone.scale * scaleMult).toFixed(2));
    const tiltDeg = Math.round((seededUnit(seed, 2) - 0.5) * 44);

    const { stemPts, leaves, berries } = buildBotanicalTemplate(kind, scale, seed, flipX);
    const opFactor = zone.isHero ? 1 : 0.48 + seededUnit(seed, 5) * 0.38;
    const opacity = Number((minOp + opFactor * (maxOp - minOp)).toFixed(2));
    const lifeDurSec = Math.round(24 + seededUnit(seed, 14) * 10);
    const initialDelaySec =
      cycle.generation === 0
        ? Number((-(MOTIF_INITIAL_PHASE[idx % MOTIF_INITIAL_PHASE.length] * lifeDurSec)).toFixed(2))
        : 0;

    return {
      id: `bot-${idx}-${kind}`,
      slotIndex: idx,
      instanceId: `bot-s${idx}-g${cycle.generation}`,
      kind,
      x: zone.x,
      y: zone.y,
      tiltDeg,
      seed,
      stemPts,
      leaves,
      berries,
      opacity,
      lifeDurSec,
      initialDelaySec,
      isHero: Boolean(zone.isHero),
      swayDeg: Number((2.0 + seededUnit(seed, 6) * 2.2).toFixed(2)),
      swayDurSec: Number((5.8 + seededUnit(seed, 7) * 4.2).toFixed(2)),
      swayDelaySec: Number((-seededUnit(seed, 8) * 6).toFixed(2)),
    };
  });

  // Upper-right pressed blossom emblem clear of month nav buttons
  const ex =
    safeW >= 600
      ? Math.round(Math.min(safeW - 66, colRight + 78))
      : Math.round(safeW - 44);
  const ey = safeW >= 600 ? 96 : 108;
  const radius = safeW >= 600 ? 18 : 14;
  const petalCount = 8;
  const petals = [];
  for (let i = 0; i < petalCount; i += 1) {
    const a = (i / petalCount) * Math.PI * 2 + 0.14;
    petals.push({
      pts: buildLeafBlade(0, 0, a, radius, radius * 0.42),
    });
  }

  // Warm breathing sun-motes & tiny ink seeds with parallax bleed
  const fleckCount = Math.max(0, Math.round(ambient.starfieldCount ?? 28));
  const farFlecks = [];
  for (let i = 0; i < fleckCount; i += 1) {
    const x = Number((-48 + seededUnit(monthSeed, 200 + i * 7) * (safeW + 96)).toFixed(1));
    const y = Number((24 + seededUnit(monthSeed, 201 + i * 7) * (safeH - 48)).toFixed(1));
    const inCenter = x > colLeft + 16 && x < colRight - 16 && y > 110 && y < safeH - 110;
    const baseOp = Number(
      ((0.16 + seededUnit(monthSeed, 202 + i * 7) * 0.22) * (inCenter ? 0.52 : 1)).toFixed(2),
    );
    const isGoldMote = i % 3 === 1;
    farFlecks.push({
      id: `fleck-${i}`,
      x,
      y,
      isDash: !isGoldMote && i % 4 === 0,
      isGoldMote,
      size: Number((1.1 + seededUnit(monthSeed, 203 + i * 7) * 1.6).toFixed(2)),
      tiltDeg: Math.round((seededUnit(monthSeed, 204 + i * 7) - 0.5) * 120),
      opacity: baseOp,
      driftDx: Number(((seededUnit(monthSeed, 205 + i * 7) - 0.5) * 14).toFixed(1)),
      driftDurSec: Number((6.2 + seededUnit(monthSeed, 206 + i * 7) * 5.8).toFixed(2)),
      driftDelaySec: Number((-seededUnit(monthSeed, 207 + i * 7) * 9).toFixed(2)),
    });
  }

  return {
    botanicals,
    emblem: {
      cx: ex,
      cy: ey,
      radius,
      petals,
      swayDeg: 3.2,
      swayDurSec: 9.5,
    },
    farFlecks,
  };
}

/**
 * Produces a gentle drifting breeze petal trajectory & leaf polygon for the
 * pressed-botanicals theme.
 */
export function buildDriftingPetalSpec(width, height, seed) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const goingLeft = seededUnit(seed, 1) > 0.55;
  const startX = goingLeft
    ? Math.round(safeW * (0.68 + seededUnit(seed, 2) * 0.28))
    : Math.round(safeW * (0.04 + seededUnit(seed, 2) * 0.28));
  const startY = Math.round(safeH * (0.06 + seededUnit(seed, 3) * 0.26));
  const endX = goingLeft
    ? Math.round(startX - safeW * (0.36 + seededUnit(seed, 4) * 0.3))
    : Math.round(startX + safeW * (0.36 + seededUnit(seed, 4) * 0.3));
  const endY = Math.round(startY + safeH * (0.28 + seededUnit(seed, 5) * 0.28));
  const durationMs = Math.round(5600 + seededUnit(seed, 6) * 2600);
  const size = Number((7.5 + seededUnit(seed, 7) * 3.5).toFixed(1));
  const petalPts = buildLeafBlade(0, 0, -Math.PI / 4, size, size * 0.52);

  return {
    seed,
    startX,
    startY,
    endX,
    endY,
    durationMs,
    petalPts,
  };
}

/**
 * Generates hand-sketched striped J-hook candy cane side rails, end caps,
 * and slanted peppermint stripe segments centered around (0, 0).
 */
export function buildCandyCaneGeometry(scale = 1, flipX = 1) {
  const halfW = 5.4 * scale;
  const shaftX = 11 * scale;
  const shaftBottomY = 34 * scale;
  const hookCenterY = -12 * scale;
  const hookRadius = 14 * scale;
  const hookCenterX = shaftX - hookRadius;

  const spine = [];
  const shaftSteps = 8;
  for (let i = 0; i <= shaftSteps; i += 1) {
    const t = i / shaftSteps;
    spine.push([
      shaftX,
      shaftBottomY - t * (shaftBottomY - hookCenterY),
    ]);
  }

  const arcSteps = 10;
  for (let i = 1; i <= arcSteps; i += 1) {
    const t = i / arcSteps;
    const angle = -t * Math.PI * 1.05;
    spine.push([
      hookCenterX + Math.cos(angle) * hookRadius,
      hookCenterY + Math.sin(angle) * hookRadius,
    ]);
  }

  const leftRail = [];
  const rightRail = [];
  const stripes = [];

  for (let i = 0; i < spine.length; i += 1) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(spine.length - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    const lx = Number(((spine[i][0] + nx * halfW) * flipX).toFixed(1));
    const ly = Number((spine[i][1] + ny * halfW).toFixed(1));
    const rx = Number(((spine[i][0] - nx * halfW) * flipX).toFixed(1));
    const ry = Number((spine[i][1] - ny * halfW).toFixed(1));

    leftRail.push([lx, ly]);
    rightRail.push([rx, ry]);

    if (i > 0 && i < spine.length - 1 && i % 2 === 0) {
      const slant = 2.6 * scale;
      const ux = (tx / len) * flipX;
      const uy = ty / len;
      stripes.push({
        x1: Number((lx - ux * slant).toFixed(1)),
        y1: Number((ly - uy * slant).toFixed(1)),
        x2: Number((rx + ux * slant).toFixed(1)),
        y2: Number((ry + uy * slant).toFixed(1)),
      });
    }
  }

  return {
    leftRail,
    rightRail,
    bottomCap: [leftRail[0], rightRail[0]],
    tipCap: [leftRail[leftRail.length - 1], rightRail[rightRail.length - 1]],
    stripes,
  };
}

function buildSpiceStarGeometry(scale = 1) {
  const armLen = 18 * scale;
  const barbOffset = 10.5 * scale;
  const barbLen = 5.5 * scale;
  const segments = [];

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    segments.push({
      x1: 0,
      y1: 0,
      x2: Number((ca * armLen).toFixed(1)),
      y2: Number((sa * armLen).toFixed(1)),
      main: true,
    });

    const bx = ca * barbOffset;
    const by = sa * barbOffset;
    for (const delta of [-0.62, 0.62]) {
      const ba = a + delta;
      segments.push({
        x1: Number(bx.toFixed(1)),
        y1: Number(by.toFixed(1)),
        x2: Number((bx + Math.cos(ba) * barbLen).toFixed(1)),
        y2: Number((by + Math.sin(ba) * barbLen).toFixed(1)),
        main: false,
      });
    }
  }

  return { segments };
}

function buildCinnamonBundleGeometry(scale = 1) {
  const len = 24 * scale;
  const stickA = [
    [-len, -6 * scale],
    [len, 6 * scale],
  ];
  const stickB = [
    [-len * 0.9, 9 * scale],
    [len * 0.9, -9 * scale],
  ];
  const halfT = 3.2 * scale;
  const makeStickPoly = ([[x1, y1], [x2, y2]]) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy) || 1;
    const nx = (-dy / d) * halfT;
    const ny = (dx / d) * halfT;
    return [
      [Number((x1 + nx).toFixed(1)), Number((y1 + ny).toFixed(1))],
      [Number((x2 + nx).toFixed(1)), Number((y2 + ny).toFixed(1))],
      [Number((x2 - nx).toFixed(1)), Number((y2 - ny).toFixed(1))],
      [Number((x1 - nx).toFixed(1)), Number((y1 - ny).toFixed(1))],
    ];
  };

  return {
    sticks: [makeStickPoly(stickA), makeStickPoly(stickB)],
    twineLoop: [
      [-2 * scale, -7 * scale],
      [2 * scale, 7 * scale],
    ],
    bowLeft: buildLeafBlade(0, -1, -Math.PI * 0.8, 9 * scale, 4.5 * scale),
    bowRight: buildLeafBlade(0, -1, -Math.PI * 0.2, 9 * scale, 4.5 * scale),
  };
}

function buildPeppermintSweetGeometry(scale = 1) {
  const r = 11 * scale;
  const spokes = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    spokes.push([
      [Number((Math.cos(a) * r * 0.24).toFixed(1)), Number((Math.sin(a) * r * 0.24).toFixed(1))],
      [Number((Math.cos(a + 0.35) * r * 0.65).toFixed(1)), Number((Math.sin(a + 0.35) * r * 0.65).toFixed(1))],
      [Number((Math.cos(a + 0.62) * r * 0.96).toFixed(1)), Number((Math.sin(a + 0.62) * r * 0.96).toFixed(1))],
    ]);
  }
  const wrapLeft = [
    [-r, 0],
    [-r - 9 * scale, -6 * scale],
    [-r - 7 * scale, 0],
    [-r - 9 * scale, 6 * scale],
  ];
  const wrapRight = [
    [r, 0],
    [r + 9 * scale, -6 * scale],
    [r + 7 * scale, 0],
    [r + 9 * scale, 6 * scale],
  ];
  return { radius: r, spokes, wrapLeft, wrapRight };
}

/**
 * Generates a full hand-sketched steaming cocoa mug centered near (0, 0) rim:
 * body silhouette, rounded D-handle, elliptical rim & hot-cocoa fill,
 * floating marshmallows, small front emblem, and rising steam curls.
 */
export function buildCocoaMugGeometry() {
  const bodyPts = [
    [-14, 0],
    [-13.2, 13],
    [-11.5, 22],
    [-6, 25],
    [6, 25],
    [11.5, 22],
    [13.2, 13],
    [14, 0],
  ];

  const handlePts = [
    [13.4, 5],
    [20.5, 5.5],
    [21.8, 12],
    [19.2, 18.5],
    [12.2, 19.5],
  ];

  const rimCenter = [0, 0];
  const rimRx = 14;
  const rimRy = 4.6;

  const cocoaPts = [];
  const steps = 16;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    cocoaPts.push([
      Number((Math.cos(a) * (rimRx - 1.5)).toFixed(1)),
      Number((Math.sin(a) * (rimRy - 1.1) + 0.4).toFixed(1)),
    ]);
  }

  const marshmallows = [
    { x: -5.5, y: -1.6, w: 5.2, h: 3.4, tilt: -12 },
    { x: 1.4, y: -0.9, w: 4.6, h: 3.2, tilt: 16 },
  ];

  const frontMark = [
    [-4, 13],
    [0, 10],
    [4, 13],
    [0, 16.5],
  ];

  const wisps = [
    {
      pts: [
        [-6.5, -3],
        [-10.5, -13],
        [-4.5, -24],
        [-8, -36],
      ],
      durSec: 6.2,
      delaySec: 0,
    },
    {
      pts: [
        [0.5, -4],
        [4.5, -16],
        [-1.2, -27],
        [3.5, -40],
      ],
      durSec: 7.4,
      delaySec: -2.2,
    },
    {
      pts: [
        [7.5, -3],
        [11.5, -12],
        [6, -22],
        [9.5, -33],
      ],
      durSec: 6.8,
      delaySec: -4.1,
    },
  ];

  return {
    bodyPts,
    handlePts,
    rimCenter,
    rimRx,
    rimRy,
    cocoaPts,
    marshmallows,
    frontMark,
    wisps,
  };
}

/**
 * Generates cozy asymmetric hot-cocoa & candy-cane margin illustrations,
 * a complete steaming mug tucked beneath the month nav, and drifting snow flecks.
 */
export function buildCocoaHearthScene(
  width,
  height,
  monthSeed,
  ambient = {},
  slotCycles = null,
) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const colW = Math.min(safeW, 460);
  const colLeft = (safeW - colW) / 2;
  const colRight = colLeft + colW;

  const zones = getAsymmetricMotifZones(safeW, safeH, monthSeed + 7);
  const minOp = ambient.constellationOpacityMin ?? 0.36;
  const maxOp = ambient.constellationOpacityMax ?? 0.56;
  const scaleMult = safeW >= 900 ? 1.08 : 0.84;

  const motifs = zones.map((zone, idx) => {
    const cycle = slotCycles?.[idx] ?? {
      templateIdx: idx,
      generation: 0,
    };
    const seed = monthSeed + idx * 173 + cycle.generation * 419 + 29;
    const kind =
      COCOA_MOTIF_KINDS[Math.abs(cycle.templateIdx) % COCOA_MOTIF_KINDS.length];
    const flipX = seededUnit(seed, 8) > 0.5 ? 1 : -1;
    const scale = Number((zone.scale * scaleMult).toFixed(2));
    const tiltDeg = Math.round((seededUnit(seed, 1) - 0.5) * 40);
    const opFactor = zone.isHero ? 1 : 0.48 + seededUnit(seed, 4) * 0.4;
    const opacity = Number((minOp + opFactor * (maxOp - minOp)).toFixed(2));
    const lifeDurSec = Math.round(24 + seededUnit(seed, 14) * 10);
    const initialDelaySec =
      cycle.generation === 0
        ? Number((-(MOTIF_INITIAL_PHASE[idx % MOTIF_INITIAL_PHASE.length] * lifeDurSec)).toFixed(2))
        : 0;

    const common = {
      id: `cocoa-${idx}-${kind}`,
      slotIndex: idx,
      instanceId: `cocoa-s${idx}-g${cycle.generation}`,
      kind,
      x: zone.x,
      y: zone.y,
      tiltDeg,
      seed,
      opacity,
      lifeDurSec,
      initialDelaySec,
      isHero: Boolean(zone.isHero),
      swayDeg: Number((1.6 + seededUnit(seed, 5) * 1.8).toFixed(2)),
      swayDurSec: Number((7 + seededUnit(seed, 6) * 4.5).toFixed(2)),
      swayDelaySec: Number((-seededUnit(seed, 7) * 6).toFixed(2)),
    };

    if (kind === 'candy-cane') {
      return { ...common, geometry: buildCandyCaneGeometry(scale, flipX) };
    }
    if (kind === 'cinnamon-bundle') {
      return { ...common, geometry: buildCinnamonBundleGeometry(scale) };
    }
    if (kind === 'peppermint-sweet') {
      return { ...common, geometry: buildPeppermintSweetGeometry(scale) };
    }
    return { ...common, geometry: buildSpiceStarGeometry(scale) };
  });

  // Complete steaming cocoa mug tucked neatly beneath month nav
  const sx =
    safeW >= 600
      ? Math.round(Math.min(safeW - 72, colRight + 78))
      : Math.round(safeW - 50);
  const sy = safeW >= 600 ? 118 : 122;

  const mug = {
    cx: sx,
    cy: sy,
    ...buildCocoaMugGeometry(),
  };

  // Gently drifting winter snow-dots & tiny stitched crosses
  const count = Math.max(0, Math.round(ambient.starfieldCount ?? 36));
  const snowFlecks = [];
  for (let i = 0; i < count; i += 1) {
    const x = Number((-48 + seededUnit(monthSeed, 300 + i * 9) * (safeW + 96)).toFixed(1));
    const y = Number((22 + seededUnit(monthSeed, 301 + i * 9) * (safeH - 44)).toFixed(1));
    const inCenter = x > colLeft + 16 && x < colRight - 16 && y > 110 && y < safeH - 110;
    const calmFactor = inCenter ? 0.5 : 1;
    const isCross = seededUnit(monthSeed, 302 + i * 9) > 0.72;

    snowFlecks.push({
      id: `snow-${i}`,
      x,
      y,
      isCross,
      size: Number(
        ((isCross ? 2.4 : 1.05) + seededUnit(monthSeed, 303 + i * 9) * (isCross ? 1.5 : 0.95)).toFixed(2),
      ),
      tiltDeg: Math.round((seededUnit(monthSeed, 304 + i * 9) - 0.5) * 44),
      opacity: Number(((0.18 + seededUnit(monthSeed, 305 + i * 9) * 0.24) * calmFactor).toFixed(2)),
      driftDx: Number(((seededUnit(monthSeed, 306 + i * 9) - 0.5) * 16).toFixed(1)),
      driftDy: Number((6 + seededUnit(monthSeed, 307 + i * 9) * 12).toFixed(1)),
      driftDurSec: Number((6.2 + seededUnit(monthSeed, 308 + i * 9) * 6).toFixed(2)),
      driftDelaySec: Number((-seededUnit(monthSeed, 309 + i * 9) * 10).toFixed(2)),
    });
  }

  return { motifs, mug, snowFlecks };
}
