import assert from 'node:assert/strict';
import test from 'node:test';
import rough from 'roughjs';
import { ensureVisibleInkColor, getContrastRatio } from './colorContrast.js';
import {
  buildStickerRoughPaths,
  hitTestStroke,
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
  resolveScrapbookColor,
  simplifyStrokePoints,
  STICKER_LIBRARY,
} from './stickers.js';

test('simplifyStrokePoints clamps coordinates, keeps endpoints, and caps length', () => {
  const raw = [
    [-5, 10],
    [-4.9, 10.1],
    [20, 30],
    [20.1, 30.1],
    [120, 99.999],
  ];
  const simplified = simplifyStrokePoints(raw, 0.65, 120);
  assert.deepEqual(simplified[0], [0, 10]);
  assert.deepEqual(simplified[simplified.length - 1], [100, 100]);
  assert.equal(simplified.length, 3);

  const many = Array.from({ length: 200 }, (_, i) => [i * 0.5, i * 0.4]);
  const capped = simplifyStrokePoints(many, 0.1, 40);
  assert.equal(capped.length, 40);
  assert.deepEqual(capped[0], [0, 0]);
});

test('normalizeScrapbookStrokes filters invalid entries and clamps width', () => {
  const normalized = normalizeScrapbookStrokes([
    null,
    { id: 'empty', points: [] },
    {
      id: 's1',
      points: [
        [10, 20],
        [150, -3],
      ],
      color: 'threadGold',
      width: 9,
    },
    {
      points: [[50, 50]],
      color: '',
      width: 0.2,
    },
  ]);

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 's1');
  assert.equal(normalized[0].color, 'threadGold');
  assert.equal(normalized[0].width, 4);
  assert.deepEqual(normalized[0].points[1], [100, 0]);

  assert.equal(normalized[1].id, 'stroke-3');
  assert.equal(normalized[1].color, 'thread');
  assert.equal(normalized[1].width, 1);
});

test('normalizeScrapbookStickers validates kinds, clamps scale, and wraps tilt across 360 degrees', () => {
  const normalized = normalizeScrapbookStickers([
    null,
    {
      id: 'k1',
      kind: 'unknown-kind',
      x: -20,
      y: 120,
      scale: 5,
      tiltDeg: -90,
      color: '',
    },
    {
      id: 'k2',
      kind: 'mug',
      x: 24.556,
      y: 62.111,
      scale: 0.2,
      tiltDeg: 270,
      color: 'thread',
    },
    {
      id: 'k3',
      kind: 'star',
      x: 50,
      y: 50,
      scale: 1,
      tiltDeg: 370,
      color: 'threadGold',
    },
  ]);

  assert.equal(normalized.length, 3);
  assert.deepEqual(normalized[0], {
    id: 'k1',
    kind: 'star',
    x: 0,
    y: 100,
    scale: 2.4,
    tiltDeg: -90,
    color: 'threadGold',
  });
  assert.deepEqual(normalized[1], {
    id: 'k2',
    kind: 'mug',
    x: 24.56,
    y: 62.11,
    scale: 0.45,
    tiltDeg: -90,
    color: 'thread',
  });
  assert.equal(normalized[2].tiltDeg, 10);
});

test('resolveScrapbookColor resolves tokens, raw colors, and fallback', () => {
  const colors = { thread: '#e8e0cf', threadGold: '#d9b26a' };
  assert.equal(resolveScrapbookColor('threadGold', colors), '#d9b26a');
  assert.equal(resolveScrapbookColor('#9ab8a4', colors), '#9ab8a4');
  assert.equal(resolveScrapbookColor('', colors), '#e8e0cf');
});

test('ensureVisibleInkColor and resolveScrapbookColor keep ink legible on dark and light cloths', () => {
  // Dark inks on dark cloths must lighten to >= 3.4:1 contrast
  for (const darkInk of ['#202c3d', '#382016', '#111822']) {
    for (const darkCloth of ['#031427', '#1b2621']) {
      const adjusted = ensureVisibleInkColor(darkInk, darkCloth, 3.4);
      assert.ok(
        getContrastRatio(adjusted, darkCloth) >= 3.4,
        `Expected ${adjusted} on ${darkCloth} to reach >= 3.4 contrast`,
      );
      const resolved = resolveScrapbookColor(darkInk, { cloth: darkCloth });
      assert.ok(getContrastRatio(resolved, darkCloth) >= 3.4);
    }
  }

  // Pale ink on light cloth must deepen to >= 3.4:1 contrast
  const deepened = ensureVisibleInkColor('#f2ede2', '#e9d7c5', 3.4);
  assert.ok(getContrastRatio(deepened, '#e9d7c5') >= 3.4);

  // Already-contrasting ink stays unchanged
  assert.equal(ensureVisibleInkColor('#d9b26a', '#031427', 3.4), '#d9b26a');
});

test('buildStickerRoughPaths builds non-empty Rough.js paths for every sticker kind', () => {
  const generator = rough.generator();
  assert.equal(STICKER_LIBRARY.length, 10);

  for (const item of STICKER_LIBRARY) {
    const built = buildStickerRoughPaths(generator, item.id, {
      size: 32,
      color: '#d9b26a',
      accentColor: '#e8e0cf',
      seed: 17,
    });
    assert.ok(built.paths.length > 0, `Expected paths for sticker "${item.id}"`);
    for (const p of built.paths) {
      assert.equal(typeof p.d, 'string');
      assert.ok(p.d.length > 0);
    }
  }
});

test('hitTestStroke detects hits on dots, segment midpoints, endpoints, and misses safely', () => {
  const dot = { id: 'dot', points: [[30, 40]], width: 2 };
  assert.equal(hitTestStroke(dot, 30, 40, 4), true);
  assert.equal(hitTestStroke(dot, 33.5, 40, 4), true);
  assert.equal(hitTestStroke(dot, 40, 40, 4), false);

  const line = {
    id: 'line',
    points: [
      [10, 20],
      [60, 20],
      [60, 70],
    ],
    width: 1.8,
  };
  assert.equal(hitTestStroke(line, 35, 22, 4), true);
  assert.equal(hitTestStroke(line, 10, 20, 4), true);
  assert.equal(hitTestStroke(line, 58, 50, 4), true);
  assert.equal(hitTestStroke(line, 35, 45, 4), false);

  assert.equal(hitTestStroke(null, 10, 10), false);
  assert.equal(hitTestStroke({ points: [] }, 10, 10), false);
  assert.equal(hitTestStroke(line, NaN, 20), false);
});
