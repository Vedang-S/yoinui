import { ensureVisibleInkColor } from './colorContrast.js';
import { seededUnit } from './skyCraft.js';
import { getAsymmetricMotifZones } from './skyMotifs.js';

export const BUILTIN_DECORATION_OPTIONS = [
  { id: 'stitched-night-sky', label: 'Constellations & Moon' },
  { id: 'pressed-botanicals', label: 'Pressed Herbarium' },
  { id: 'cocoa-hearth', label: 'Hearth & Spice' },
  { id: 'paper-lanterns', label: 'Lanterns & Cranes' },
  { id: 'rainy-moss', label: 'Forest Floor & Ferns' },
  { id: 'seaside-tide', label: 'Tide & Shells' },
  { id: 'tea-garden', label: 'Teacup & Blossoms' },
  { id: 'storybook-clouds', label: 'Cloudscape & Kites' },
  { id: 'meadow-moths', label: 'Wildflowers & Moths' },
  { id: 'autumn-stitch', label: 'Autumn Stitch' },
  { id: 'none', label: 'Plain cloth' },
];

export const EXTENDED_DECORATION_KINDS = new Set([
  'paper-lanterns',
  'rainy-moss',
  'seaside-tide',
  'tea-garden',
  'storybook-clouds',
  'meadow-moths',
  'autumn-stitch',
]);

const KIND_SEED_OFFSET = {
  'paper-lanterns': 101,
  'rainy-moss': 211,
  'seaside-tide': 307,
  'tea-garden': 409,
  'storybook-clouds': 503,
  'meadow-moths': 607,
  'autumn-stitch': 709,
};

const MOTIF_INITIAL_PHASE = [0.42, 0.08, 0.71, 0.28, 0.57, 0.16];

function extract(generator, drawable, fallbackStroke, fallbackWidth = 1.05) {
  return generator.toPaths(drawable).map((info) => ({
    d: info.d,
    stroke: info.stroke || fallbackStroke,
    strokeWidth: info.strokeWidth || fallbackWidth,
    fill: info.fill && info.fill !== 'none' ? info.fill : 'none',
  }));
}

function buildLeafPoly(bx, by, angleRad, length, width) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const nx = -s;
  const ny = c;
  return [
    [bx, by],
    [bx + c * length * 0.35 + nx * width * 0.55, by + s * length * 0.35 + ny * width * 0.55],
    [bx + c * length * 0.72 + nx * width * 0.32, by + s * length * 0.72 + ny * width * 0.32],
    [bx + c * length, by + s * length],
    [bx + c * length * 0.72 - nx * width * 0.32, by + s * length * 0.72 - ny * width * 0.32],
    [bx + c * length * 0.35 - nx * width * 0.55, by + s * length * 0.35 - ny * width * 0.55],
  ];
}

function buildMotifArtwork(generator, kind, variantIdx, scale, seed, palette) {
  const { primary, soft, accent } = palette;
  const opts = {
    seed,
    roughness: 1.15,
    bowing: 0.75,
    stroke: primary,
    strokeWidth: 1.1,
    disableMultiStroke: true,
  };
  const paths = [];
  const dots = [];
  const push = (drawable, stroke = primary, width = 1.1) => {
    paths.push(...extract(generator, drawable, stroke, width));
  };

  const v = Math.abs(variantIdx) % 3;
  const s = scale;

  switch (kind) {
    case 'paper-lanterns': {
      if (v === 0) {
        // Ribbed paper lantern with tassel
        const body = [
          [-9 * s, -14 * s],
          [9 * s, -14 * s],
          [13 * s, -4 * s],
          [13 * s, 5 * s],
          [8 * s, 14 * s],
          [-8 * s, 14 * s],
          [-13 * s, 5 * s],
          [-13 * s, -4 * s],
        ];
        push(generator.polygon(body, { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 4.5, fillWeight: 0.42 }), accent);
        push(generator.line(-12 * s, -2 * s, 12 * s, -2 * s, { ...opts, seed: seed + 3, stroke: soft, strokeWidth: 0.85 }), soft, 0.85);
        push(generator.line(-11 * s, 6 * s, 11 * s, 6 * s, { ...opts, seed: seed + 5, stroke: soft, strokeWidth: 0.85 }), soft, 0.85);
        push(generator.line(0, 14 * s, 0, 26 * s, { ...opts, seed: seed + 7, stroke: accent, strokeWidth: 1.1 }), accent);
        push(generator.line(-3 * s, 26 * s, 3 * s, 26 * s, { ...opts, seed: seed + 9, stroke: accent }), accent);
        dots.push({ cx: 0, cy: 1 * s, r: 2.6 * s, fill: accent });
      } else if (v === 1) {
        // Folded origami crane
        push(generator.polygon([[-18 * s, -6 * s], [-2 * s, -2 * s], [6 * s, 8 * s], [-10 * s, 4 * s]], opts));
        push(generator.polygon([[-2 * s, -2 * s], [10 * s, -14 * s], [14 * s, 2 * s], [2 * s, 4 * s]], { ...opts, seed: seed + 5, fill: soft, fillStyle: 'hachure', hachureGap: 4, fillWeight: 0.4 }));
        push(generator.curve([[10 * s, -4 * s], [17 * s, -14 * s], [22 * s, -12 * s]], { ...opts, seed: seed + 9, stroke: accent }), accent);
        push(generator.line(-10 * s, 4 * s, -22 * s, -10 * s, { ...opts, seed: seed + 13, stroke: soft }), soft);
      } else {
        // Diamond lucky knot
        push(generator.polygon([[0, -14 * s], [12 * s, 0], [0, 14 * s], [-12 * s, 0]], { ...opts, stroke: accent }), accent);
        push(generator.polygon([[0, -7 * s], [6 * s, 0], [0, 7 * s], [-6 * s, 0]], { ...opts, seed: seed + 5, stroke: soft }), soft);
        push(generator.line(0, 14 * s, 0, 24 * s, { ...opts, seed: seed + 9, stroke: accent }), accent);
        dots.push({ cx: 0, cy: 0, r: 2.1 * s, fill: accent });
      }
      break;
    }

    case 'rainy-moss': {
      if (v === 0) {
        // Coiled fiddlehead fern
        const coil = [];
        for (let i = 0; i <= 14; i += 1) {
          const t = i / 14;
          const a = t * Math.PI * 2.2;
          const rad = (11 - t * 8.5) * s;
          coil.push([Math.cos(a) * rad, -8 * s + Math.sin(a) * rad]);
        }
        push(generator.curve([[0, 24 * s], [-2 * s, 8 * s], ...coil], { ...opts, stroke: primary }), primary);
        dots.push({ cx: -5 * s, cy: 14 * s, r: 1.8 * s, fill: accent });
      } else if (v === 1) {
        // Woodland mushroom pair
        for (const [ox, oy, ms] of [[-7 * s, 4 * s, 1], [9 * s, 10 * s, 0.68]]) {
          const cap = [
            [ox - 12 * s * ms, oy],
            [ox - 9 * s * ms, oy - 9 * s * ms],
            [ox, oy - 12 * s * ms],
            [ox + 9 * s * ms, oy - 9 * s * ms],
            [ox + 12 * s * ms, oy],
          ];
          push(generator.polygon(cap, { ...opts, seed: seed + Math.round(ox), stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 3.8, fillWeight: 0.45 }), accent);
          push(generator.polygon([[ox - 4 * s * ms, oy], [ox + 4 * s * ms, oy], [ox + 5 * s * ms, oy + 12 * s * ms], [ox - 5 * s * ms, oy + 12 * s * ms]], { ...opts, seed: seed + 13 + Math.round(ox) }));
          dots.push({ cx: ox - 3 * s * ms, cy: oy - 6 * s * ms, r: 1.4 * s * ms, fill: primary });
          dots.push({ cx: ox + 4 * s * ms, cy: oy - 4 * s * ms, r: 1.2 * s * ms, fill: primary });
        }
      } else {
        // Clover sprig with dew drops
        push(generator.curve([[0, 22 * s], [2 * s, 6 * s], [0, -6 * s]], { ...opts, stroke: soft }), soft);
        for (let i = 0; i < 3; i += 1) {
          const a = -Math.PI / 2 + (i - 1) * 1.1;
          push(generator.polygon(buildLeafPoly(0, -4 * s, a, 14 * s, 10 * s), { ...opts, seed: seed + i * 7, fill: soft, fillStyle: 'hachure', hachureGap: 4, fillWeight: 0.35 }));
        }
        dots.push({ cx: 9 * s, cy: -11 * s, r: 2 * s, fill: accent });
        dots.push({ cx: -10 * s, cy: 2 * s, r: 1.6 * s, fill: accent });
      }
      break;
    }

    case 'seaside-tide': {
      if (v === 0) {
        // Fluted scallop shell
        const fan = [[0, 14 * s]];
        for (let i = 0; i <= 6; i += 1) {
          const a = -Math.PI * 0.85 + (i / 6) * Math.PI * 0.7;
          fan.push([Math.cos(a) * 18 * s, 10 * s + Math.sin(a) * 20 * s]);
        }
        push(generator.polygon(fan, { ...opts, stroke: primary }));
        for (let i = 1; i <= 5; i += 1) {
          const a = -Math.PI * 0.82 + (i / 6) * Math.PI * 0.64;
          push(generator.line(0, 13 * s, Math.cos(a) * 16 * s, 9 * s + Math.sin(a) * 18 * s, { ...opts, seed: seed + i * 3, stroke: soft, strokeWidth: 0.85 }), soft, 0.85);
        }
      } else if (v === 1) {
        // Spiral nautilus shell
        const spiral = [];
        for (let i = 0; i <= 18; i += 1) {
          const t = i / 18;
          const a = t * Math.PI * 3.1;
          const rad = (2 + t * 14) * s;
          spiral.push([Math.cos(a) * rad, Math.sin(a) * rad]);
        }
        push(generator.curve(spiral, { ...opts, stroke: accent, strokeWidth: 1.15 }), accent);
        dots.push({ cx: 0, cy: 0, r: 1.8 * s, fill: accent });
      } else {
        // Wavy kelp frond
        push(generator.curve([[0, 26 * s], [-6 * s, 10 * s], [6 * s, -6 * s], [-2 * s, -22 * s]], { ...opts, stroke: soft }), soft);
        push(generator.polygon(buildLeafPoly(-4 * s, 8 * s, -2.1, 16 * s, 7 * s), { ...opts, seed: seed + 5 }));
        push(generator.polygon(buildLeafPoly(4 * s, -4 * s, -0.7, 15 * s, 6.5 * s), { ...opts, seed: seed + 9 }));
      }
      break;
    }

    case 'tea-garden': {
      if (v === 0) {
        // Plum-blossom bough
        push(generator.curve([[-20 * s, 10 * s], [-4 * s, 2 * s], [10 * s, -6 * s], [22 * s, -12 * s]], { ...opts, stroke: primary }), primary);
        for (const [bx, by] of [[-4 * s, 2 * s], [12 * s, -8 * s]]) {
          for (let p = 0; p < 5; p += 1) {
            const a = (p / 5) * Math.PI * 2;
            push(generator.ellipse(bx + Math.cos(a) * 4.5 * s, by + Math.sin(a) * 4.5 * s, 5 * s, 4.2 * s, { ...opts, seed: seed + p * 5 + Math.round(bx), stroke: accent, strokeWidth: 0.9 }), accent, 0.9);
          }
          dots.push({ cx: bx, cy: by, r: 1.8 * s, fill: accent });
        }
      } else if (v === 1) {
        // Paired tea leaves
        push(generator.curve([[0, 18 * s], [1 * s, 4 * s], [0, -10 * s]], { ...opts, stroke: soft }), soft);
        push(generator.polygon(buildLeafPoly(0, 6 * s, -2.2, 18 * s, 8 * s), { ...opts, seed: seed + 5, fill: soft, fillStyle: 'hachure', hachureGap: 4, fillWeight: 0.4 }));
        push(generator.polygon(buildLeafPoly(0, 2 * s, -0.8, 17 * s, 7.5 * s), { ...opts, seed: seed + 11 }));
      } else {
        // Scattered blossom petals
        for (let i = 0; i < 4; i += 1) {
          const px = ((i % 2) * 16 - 8) * s;
          const py = (Math.floor(i / 2) * 14 - 7) * s;
          push(generator.polygon(buildLeafPoly(px, py, i * 1.3 - 0.8, 10 * s, 5.2 * s), { ...opts, seed: seed + i * 7, stroke: accent, fill: i % 2 === 0 ? accent : 'none', fillStyle: 'hachure', hachureGap: 3.5, fillWeight: 0.4 }), accent);
        }
      }
      break;
    }

    case 'storybook-clouds': {
      if (v === 0) {
        // Layered stitched cumulus cloud
        const pts = [
          [-20 * s, 8 * s],
          [-22 * s, -1 * s],
          [-13 * s, -5 * s],
          [-7 * s, -14 * s],
          [5 * s, -13 * s],
          [11 * s, -5 * s],
          [21 * s, -2 * s],
          [20 * s, 8 * s],
        ];
        push(generator.polygon(pts, opts));
        push(generator.line(-14 * s, 4 * s, 12 * s, 4 * s, { ...opts, seed: seed + 7, stroke: soft, strokeWidth: 0.85 }), soft, 0.85);
      } else if (v === 1) {
        // Diamond paper kite with tailed string
        const kite = [[0, -16 * s], [12 * s, -2 * s], [0, 12 * s], [-12 * s, -2 * s]];
        push(generator.polygon(kite, { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 4.5, fillWeight: 0.4 }), accent);
        push(generator.line(0, -16 * s, 0, 12 * s, { ...opts, seed: seed + 3, stroke: primary }), primary);
        push(generator.line(-12 * s, -2 * s, 12 * s, -2 * s, { ...opts, seed: seed + 5, stroke: primary }), primary);
        push(generator.curve([[0, 12 * s], [-6 * s, 20 * s], [5 * s, 28 * s], [-2 * s, 35 * s]], { ...opts, seed: seed + 9, stroke: soft }), soft);
      } else {
        // Pair of gliding bird silhouettes
        for (const [bx, by, bs] of [[-8 * s, -4 * s, 1], [10 * s, 6 * s, 0.72]]) {
          push(generator.curve([[bx - 10 * s * bs, by], [bx - 4 * s * bs, by - 5 * s * bs], [bx, by]], { ...opts, seed: seed + Math.round(bx), stroke: soft }), soft);
          push(generator.curve([[bx, by], [bx + 5 * s * bs, by - 5 * s * bs], [bx + 10 * s * bs, by]], { ...opts, seed: seed + 5 + Math.round(bx), stroke: soft }), soft);
        }
      }
      break;
    }

    case 'meadow-moths': {
      if (v === 0) {
        // Stitched luna moth
        push(generator.polygon([[0, -2 * s], [-18 * s, -12 * s], [-16 * s, 6 * s], [-4 * s, 12 * s]], { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 4.4, fillWeight: 0.38 }), accent);
        push(generator.polygon([[0, -2 * s], [18 * s, -12 * s], [16 * s, 6 * s], [4 * s, 12 * s]], { ...opts, seed: seed + 5, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 4.4, fillWeight: 0.38 }), accent);
        push(generator.line(0, -10 * s, 0, 12 * s, { ...opts, seed: seed + 9, stroke: primary, strokeWidth: 1.5 }), primary, 1.5);
        push(generator.curve([[0, -10 * s], [-4 * s, -17 * s], [-7 * s, -18 * s]], { ...opts, seed: seed + 11, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
        push(generator.curve([[0, -10 * s], [4 * s, -17 * s], [7 * s, -18 * s]], { ...opts, seed: seed + 13, stroke: soft, strokeWidth: 0.9 }), soft, 0.9);
        dots.push({ cx: -10 * s, cy: -3 * s, r: 1.8 * s, fill: primary });
        dots.push({ cx: 10 * s, cy: -3 * s, r: 1.8 * s, fill: primary });
      } else if (v === 1) {
        // Chamomile daisy bloom
        push(generator.curve([[0, 22 * s], [-2 * s, 8 * s], [0, -2 * s]], { ...opts, stroke: soft }), soft);
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          push(generator.polygon(buildLeafPoly(0, -4 * s, a, 12 * s, 4.6 * s), { ...opts, seed: seed + i * 5 }));
        }
        dots.push({ cx: 0, cy: -4 * s, r: 3.1 * s, fill: accent });
      } else {
        // Meadow seed-pod grass
        push(generator.curve([[-2 * s, 24 * s], [2 * s, 6 * s], [6 * s, -14 * s]], { ...opts, stroke: soft }), soft);
        for (let i = 0; i < 4; i += 1) {
          const y = (10 - i * 7) * s;
          const x = (i - 0.5) * 1.4 * s;
          dots.push({ cx: x - 4 * s, cy: y - 2 * s, r: 1.7 * s, fill: accent });
          dots.push({ cx: x + 4 * s, cy: y - 4 * s, r: 1.5 * s, fill: soft });
        }
      }
      break;
    }

    case 'autumn-stitch':
    default: {
      if (v === 0) {
        // Lobed stitched oak leaf
        const oak = [
          [0, 18 * s],
          [-6 * s, 10 * s],
          [-13 * s, 6 * s],
          [-9 * s, -1 * s],
          [-14 * s, -8 * s],
          [-6 * s, -12 * s],
          [0, -20 * s],
          [6 * s, -12 * s],
          [14 * s, -8 * s],
          [9 * s, -1 * s],
          [13 * s, 6 * s],
          [6 * s, 10 * s],
        ];
        push(generator.polygon(oak, { ...opts, stroke: accent, fill: accent, fillStyle: 'hachure', hachureGap: 4.2, fillWeight: 0.4 }), accent);
        push(generator.line(0, 22 * s, 0, -16 * s, { ...opts, seed: seed + 5, stroke: primary }), primary);
      } else if (v === 1) {
        // Acorn on short twig
        push(generator.polygon([[-9 * s, -2 * s], [9 * s, -2 * s], [8 * s, 10 * s], [0, 17 * s], [-8 * s, 10 * s]], { ...opts, stroke: primary }));
        push(generator.polygon([[-11 * s, -2 * s], [-9 * s, -10 * s], [0, -13 * s], [9 * s, -10 * s], [11 * s, -2 * s]], { ...opts, seed: seed + 5, stroke: accent, fill: accent, fillStyle: 'cross-hatch', hachureGap: 3.6, fillWeight: 0.45 }), accent);
        push(generator.line(0, -13 * s, 2 * s, -20 * s, { ...opts, seed: seed + 9, stroke: primary, strokeWidth: 1.4 }), primary, 1.4);
      } else {
        // 5-point maple leaf
        const maple = [
          [0, 16 * s],
          [-4 * s, 8 * s],
          [-15 * s, 5 * s],
          [-10 * s, -1 * s],
          [-13 * s, -10 * s],
          [-5 * s, -8 * s],
          [0, -18 * s],
          [5 * s, -8 * s],
          [13 * s, -10 * s],
          [10 * s, -1 * s],
          [15 * s, 5 * s],
          [4 * s, 8 * s],
        ];
        push(generator.polygon(maple, { ...opts, stroke: primary, fill: soft, fillStyle: 'hachure', hachureGap: 4.2, fillWeight: 0.36 }));
        push(generator.line(0, 22 * s, 0, -12 * s, { ...opts, seed: seed + 7, stroke: primary }), primary);
      }
      break;
    }
  }

  return { paths, dots };
}

function buildEmblem(generator, kind, cx, cy, monthSeed, palette) {
  const { primary, soft, accent } = palette;
  const opts = {
    seed: monthSeed + 701,
    roughness: 1.05,
    bowing: 0.7,
    stroke: accent,
    strokeWidth: 1.15,
    disableMultiStroke: true,
  };
  const paths = [];
  const dots = [];
  const wisps = [];

  if (kind === 'tea-garden') {
    paths.push(
      ...extract(
        generator,
        generator.polygon([[-13, -1], [13, -1], [10, 14], [4, 18], [-4, 18], [-10, 14]], {
          ...opts,
          stroke: primary,
          fill: accent,
          fillStyle: 'hachure',
          hachureGap: 4.2,
          fillWeight: 0.42,
        }),
        primary,
      ),
      ...extract(
        generator,
        generator.curve([[12, 3], [19, 4], [19, 12], [11, 13]], { ...opts, seed: monthSeed + 709, stroke: primary }),
        primary,
      ),
      ...extract(generator, generator.ellipse(0, -1, 26, 7, { ...opts, seed: monthSeed + 713, stroke: primary }), primary),
    );
    const wispSpecs = [
      { pts: [[-5, -6], [-8, -16], [-3, -25]], durSec: 6.2, delaySec: 0 },
      { pts: [[1, -7], [5, -18], [0, -28]], durSec: 7.4, delaySec: -2.1 },
      { pts: [[7, -6], [10, -15], [5, -24]], durSec: 6.8, delaySec: -4.0 },
    ];
    wispSpecs.forEach((ws, idx) => {
      wisps.push({
        id: `tea-wisp-${idx}`,
        durSec: ws.durSec,
        delaySec: ws.delaySec,
        paths: extract(generator, generator.curve(ws.pts, { ...opts, seed: monthSeed + 720 + idx * 7, stroke: soft, strokeWidth: 1.05 }), soft, 1.05),
      });
    });
  } else if (kind === 'paper-lanterns') {
    const built = buildMotifArtwork(generator, 'paper-lanterns', 0, 1.0, monthSeed + 711, palette);
    paths.push(...built.paths);
    dots.push(...built.dots);
  } else if (kind === 'rainy-moss') {
    paths.push(
      ...extract(generator, generator.curve([[-16, 10], [-4, -2], [10, -10], [18, -12]], { ...opts, stroke: soft }), soft),
    );
    dots.push({ cx: -6, cy: 10, r: 2.3, fill: accent });
    dots.push({ cx: 5, cy: 2, r: 2.0, fill: accent });
    dots.push({ cx: 14, cy: -4, r: 1.8, fill: accent });
  } else if (kind === 'seaside-tide') {
    paths.push(
      ...extract(generator, generator.curve([[-18, 6], [-10, -6], [-1, -2], [6, -12], [14, -4], [19, 6]], { ...opts, stroke: accent }), accent),
      ...extract(generator, generator.curve([[-16, 12], [-4, 8], [10, 12], [18, 10]], { ...opts, seed: monthSeed + 719, stroke: soft }), soft),
    );
    dots.push({ cx: 6, cy: -16, r: 1.8, fill: primary });
    dots.push({ cx: 12, cy: -13, r: 1.4, fill: primary });
  } else if (kind === 'storybook-clouds') {
    const built = buildMotifArtwork(generator, 'storybook-clouds', 0, 0.85, monthSeed + 723, palette);
    paths.push(...built.paths);
    dots.push({ cx: 12, cy: -14, r: 2.2, fill: accent });
  } else if (kind === 'meadow-moths') {
    const built = buildMotifArtwork(generator, 'meadow-moths', 0, 0.92, monthSeed + 733, palette);
    paths.push(...built.paths);
    dots.push(...built.dots);
  } else {
    paths.push(
      ...extract(generator, generator.circle(0, 0, 28, { ...opts, stroke: soft, strokeWidth: 1.1 }), soft),
    );
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      dots.push({ cx: Math.cos(a) * 14, cy: Math.sin(a) * 14, r: 2.2, fill: accent });
    }
  }

  return {
    cx,
    cy,
    swayDeg: 2.8,
    swayDurSec: 8.6,
    paths,
    dots,
    wisps,
  };
}

/**
 * Generates living, asymmetric, contrast-aware Rough.js decoration scenes for
 * any of the 7 extended built-in background decoration kinds.
 */
export function buildThemedDecorationScene(
  kind,
  width,
  height,
  monthSeed,
  ambient = {},
  slotCycles = null,
  generator,
  colors = {},
) {
  const safeW = Math.max(320, width);
  const safeH = Math.max(540, height);
  const colW = Math.min(safeW, 460);
  const colRight = (safeW + colW) / 2;

  const clothBg = colors.cloth ?? '#031427';
  const palette = {
    primary: ensureVisibleInkColor(colors.thread ?? '#e8e0cf', clothBg, 3.2),
    soft: ensureVisibleInkColor(colors.threadSoft ?? '#a9b0b8', clothBg, 2.8),
    accent: ensureVisibleInkColor(
      colors[ambient?.accentColorToken] ?? colors.threadGold ?? '#d9b26a',
      clothBg,
      3.2,
    ),
  };

  const offset = KIND_SEED_OFFSET[kind] ?? 101;
  const zones = getAsymmetricMotifZones(safeW, safeH, monthSeed + offset);
  const minOp = ambient?.constellationOpacityMin ?? 0.24;
  const maxOp = ambient?.constellationOpacityMax ?? 0.46;
  const scaleMult = safeW >= 900 ? 1.08 : 0.86;

  const motifs = zones.map((zone, idx) => {
    const cycle = slotCycles?.[idx] ?? {
      templateIdx: idx,
      generation: 0,
    };
    const seed = monthSeed + offset + idx * 137 + cycle.generation * 389;
    const scale = Number((zone.scale * scaleMult).toFixed(2));
    const tiltDeg = Math.round((seededUnit(seed, 2) - 0.5) * 34);
    const opFactor = zone.isHero ? 1 : 0.5 + seededUnit(seed, 5) * 0.36;
    const opacity = Number((minOp + opFactor * (maxOp - minOp)).toFixed(2));
    const lifeDurSec = Math.round(24 + seededUnit(seed, 14) * 10);
    const initialDelaySec =
      cycle.generation === 0
        ? Number((-(MOTIF_INITIAL_PHASE[idx % MOTIF_INITIAL_PHASE.length] * lifeDurSec)).toFixed(2))
        : 0;
    const built = buildMotifArtwork(
      generator,
      kind,
      cycle.templateIdx,
      scale,
      seed,
      palette,
    );

    return {
      id: `${kind}-${idx}`,
      slotIndex: idx,
      instanceId: `${kind}-s${idx}-g${cycle.generation}`,
      x: zone.x,
      y: zone.y,
      tiltDeg,
      opacity,
      lifeDurSec,
      initialDelaySec,
      swayDeg: Number((1.8 + seededUnit(seed, 6) * 2.0).toFixed(2)),
      swayDurSec: Number((6.2 + seededUnit(seed, 7) * 4.4).toFixed(2)),
      swayDelaySec: Number((-seededUnit(seed, 8) * 6).toFixed(2)),
      paths: built.paths,
      dots: built.dots,
    };
  });

  const ex =
    safeW >= 600
      ? Math.round(Math.min(safeW - 68, colRight + 78))
      : Math.round(safeW - 48);
  const ey = safeW >= 600 ? 112 : 118;
  const emblem = buildEmblem(generator, kind, ex, ey, monthSeed + offset, palette);

  return { kind, motifs, emblem };
}
