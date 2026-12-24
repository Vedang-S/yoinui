import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTheme, resolveThreadColor } from './themeSchema.js';

const mockFallback = {
  id: 'indigo-linen',
  name: 'Indigo linen',
  colorScheme: 'dark',
  colors: {
    clothShadow: '#03060a',
    cloth: '#031427',
    clothLight: '#04233c',
    thread: '#e8e0cf',
    threadSoft: '#a9b0b8',
    threadGold: '#d9b26a',
  },
  typography: {
    hand: "'Reenie Beanie', 'Alegreya', Georgia, cursive",
    display: "'Alegreya', Georgia, serif",
    ui: "'Alegreya Sans', system-ui, sans-serif",
  },
  background: {
    image: '/weave.svg',
    repeat: 'repeat',
    size: '240px 240px',
    opacity: 0.85,
    edgeFolds: true,
    scrim: null,
  },
  dayShape: {
    kind: 'stitched-star',
    points: 5,
    innerRatio: 0.43,
    jitter: 0.16,
    rough: { roughness: 2.0, bowing: 1.7, disableMultiStroke: false },
    emptyToday: { strokeToken: 'threadGold', strokeWidth: 1.75, dashArray: '5 4', fill: 'none' },
    saved: { strokeToken: 'thread', strokeWidth: 1.6, fillToken: 'thread', fillStyle: 'hachure' },
    favourite: { strokeToken: 'threadGold', fillToken: 'threadGold' },
    threadPalette: [
      { id: 'linen', label: 'Linen', color: '#e8e0cf' },
      { id: 'rose', label: 'Dusty rose', color: '#d89b96' },
    ],
    defaultThreadId: 'linen',
  },
  craft: {
    headerTiltDeg: -1.8,
    promptTiltDeg: -1.4,
    actionTiltDeg: -3.2,
    noteTiltDeg: -0.9,
    starNoteTiltDeg: -4,
    patch: {
      kind: 'watercolor-wash',
      brushStyle: 'zigzag',
      roughness: 2.3,
      bowing: 1.8,
      organicWobble: 7,
      fillToken: 'clothLight',
      accentToken: 'threadGold',
      washOpacity: 0.92,
      bleedOpacity: 0.48,
      brushOpacity: 0.62,
      whisperOpacity: 0.09,
      image: null,
    },
    underline: {
      roughness: 2.1,
      bowing: 1.6,
      strokeToken: 'threadGold',
      strokeWidth: 1.35,
      dashArray: '6 4',
    },
  },
  friendsMark: { kind: 'running-stitch-dot', strokeToken: 'threadSoft' },
  animation: {
    stitchDurationMs: 750,
    subtleTransitionMs: 180,
    ambient: {
      kind: 'stitched-night-sky',
      constellations: true,
      constellationOpacityMin: 0.13,
      constellationOpacityMax: 0.31,
      constellationDriftMs: 24000,
      crescentMoon: true,
      shootingStars: true,
      shootingStarIntervalMs: 11000,
      shootingStarMinDurationMs: 1900,
      shootingStarMaxDurationMs: 3000,
      shootingStarColorTokens: ['thread', 'threadGold', 'threadSoft'],
      accentColorToken: 'threadGold',
    },
  },
};

test('returns fallback when rawTheme is null or invalid', () => {
  assert.deepEqual(normalizeTheme(null, mockFallback), mockFallback);
  assert.deepEqual(normalizeTheme(undefined, mockFallback), mockFallback);
});

test('fills missing colour, background, dayShape, typography, and craft tokens from fallback', () => {
  const partial = {
    id: 'summer-cotton',
    name: 'Summer cotton',
    colors: {
      cloth: '#112233',
      thread: '',
    },
    background: {
      image: null,
      scrim: 'rgba(3, 6, 10, 0.45)',
    },
    craft: {
      headerTiltDeg: 1.2,
      patch: {
        kind: 'watercolor-wash',
        brushStyle: 'hachure',
        organicWobble: 5,
        whisperOpacity: 0.12,
      },
    },
  };

  const normalized = normalizeTheme(partial, mockFallback);
  assert.equal(normalized.id, 'summer-cotton');
  assert.equal(normalized.colors.cloth, '#112233');
  assert.equal(normalized.colors.thread, '#e8e0cf');
  assert.equal(normalized.colors.threadGold, '#d9b26a');
  assert.equal(normalized.typography.hand, mockFallback.typography.hand);
  assert.equal(normalized.background.image, null);
  assert.equal(normalized.background.scrim, 'rgba(3, 6, 10, 0.45)');
  assert.equal(normalized.dayShape.points, 5);
  assert.equal(normalized.dayShape.jitter, 0.16);
  assert.equal(normalized.dayShape.emptyToday.strokeToken, 'threadGold');
  assert.equal(normalized.craft.headerTiltDeg, 1.2);
  assert.equal(normalized.craft.actionTiltDeg, -3.2);
  assert.equal(normalized.craft.patch.kind, 'watercolor-wash');
  assert.equal(normalized.craft.patch.brushStyle, 'hachure');
  assert.equal(normalized.craft.patch.organicWobble, 5);
  assert.equal(normalized.craft.patch.roughness, 2.3);
  assert.equal(normalized.craft.patch.bowing, 1.8);
  assert.equal(normalized.craft.patch.washOpacity, 0.92);
  assert.equal(normalized.craft.patch.bleedOpacity, 0.48);
  assert.equal(normalized.craft.patch.brushOpacity, 0.62);
  assert.equal(normalized.craft.patch.whisperOpacity, 0.12);
  assert.equal(normalized.craft.patch.image, null);
  assert.equal(normalized.craft.underline.strokeToken, 'threadGold');
  assert.equal(normalized.animation.ambient.shootingStars, true);
  assert.equal(normalized.animation.ambient.constellationOpacityMin, 0.13);
  assert.equal(normalized.animation.ambient.constellationOpacityMax, 0.31);
  assert.equal(normalized.animation.ambient.shootingStarMinDurationMs, 1900);
  assert.equal(normalized.animation.ambient.constellationCycleMs, 24000);
  assert.equal(normalized.animation.ambient.starfieldCount, 42);
  assert.equal(normalized.animation.ambient.moonPhase, true);
  assert.equal(normalized.animation.ambient.personalConstellation, true);
  assert.equal(normalized.animation.ambient.personalThreadOpacity, 0.22);
  assert.equal(normalized.animation.ambient.personalThreadColorToken, 'threadSoft');
  assert.equal(normalized.animation.ambient.parallaxDepth, 1);
  assert.equal(normalized.craft.patch.actionFill, null);
  assert.equal(normalized.craft.patch.actionText, null);
  assert.equal(normalized.dayShape.threadPalette.length, 2);
  assert.equal(resolveThreadColor(normalized, 'rose'), '#d89b96');
  assert.equal(resolveThreadColor(normalized, 'unknown'), '#e8e0cf');

  const customAmbient = normalizeTheme(
    {
      id: 'custom-night',
      craft: {
        patch: {
          actionFill: '#222c3c',
          actionText: '#f4ecde',
        },
      },
      animation: {
        ambient: {
          constellationCycleMs: 36000,
          starfieldCount: 60,
          crescentMoon: false,
          personalConstellation: false,
          personalThreadOpacity: 0.3,
          personalThreadColorToken: 'threadGold',
          parallaxDepth: 1.5,
        },
      },
    },
    mockFallback,
  );
  assert.equal(customAmbient.craft.patch.actionFill, '#222c3c');
  assert.equal(customAmbient.craft.patch.actionText, '#f4ecde');
  assert.equal(customAmbient.animation.ambient.constellationCycleMs, 36000);
  assert.equal(customAmbient.animation.ambient.starfieldCount, 60);
  assert.equal(customAmbient.animation.ambient.moonPhase, false);
  assert.equal(customAmbient.animation.ambient.personalConstellation, false);
  assert.equal(customAmbient.animation.ambient.personalThreadOpacity, 0.3);
  assert.equal(customAmbient.animation.ambient.personalThreadColorToken, 'threadGold');
  assert.equal(customAmbient.animation.ambient.parallaxDepth, 1.5);

  const optedOut = normalizeTheme(
    { id: 'plain', animation: { ambient: null } },
    mockFallback,
  );
  assert.equal(optedOut.animation.ambient, null);
});

test('preserves custom theme metadata and custom canvas decoration data', () => {
  const customRaw = {
    id: 'custom-sketch',
    name: 'Sketch cloth',
    isCustom: true,
    createdAt: 1000,
    updatedAt: 2000,
    customMeta: {
      decorationMode: 'custom',
      ambientKind: 'custom-canvas',
      cloth: '#182428',
    },
    animation: {
      ambient: {
        kind: 'custom-canvas',
        constellations: false,
        customStrokes: [
          {
            id: 'st-1',
            points: [
              [12, 18],
              [22, 30],
            ],
            color: 'threadGold',
            width: 2.2,
          },
        ],
        customStickers: [
          {
            id: 'sk-1',
            kind: 'crescent',
            x: 78,
            y: 22,
            scale: 1.2,
            tiltDeg: -12,
            color: 'thread',
          },
        ],
      },
    },
  };

  const normalized = normalizeTheme(customRaw, mockFallback);
  assert.equal(normalized.isCustom, true);
  assert.equal(normalized.createdAt, 1000);
  assert.equal(normalized.updatedAt, 2000);
  assert.equal(normalized.customMeta.decorationMode, 'custom');
  assert.equal(normalized.animation.ambient.kind, 'custom-canvas');
  assert.equal(normalized.animation.ambient.customStrokes.length, 1);
  assert.equal(normalized.animation.ambient.customStickers.length, 1);
  assert.equal(normalized.animation.ambient.customStickers[0].kind, 'crescent');
  assert.equal(normalized.animation.ambient.motion, 'glimmer-motes');

  const withMotion = normalizeTheme(
    {
      id: 'custom-rain',
      animation: { ambient: { kind: 'pressed-botanicals', motion: 'rain-threads' } },
    },
    mockFallback,
  );
  assert.equal(withMotion.animation.ambient.motion, 'rain-threads');
});
