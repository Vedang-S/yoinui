import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCustomThemeObject,
  CUSTOM_AMBIENT_OPTIONS,
  generateRandomThemeInput,
  getContrastRatio,
  getRelativeLuminance,
} from './customThemeBuilder.js';
import { BACKGROUND_ANIMATION_OPTIONS } from '../lib/skyAnimations.js';
import { normalizeTheme } from './themeSchema.js';

test('getContrastRatio calculates black/white near 21 and identical colors as 1', () => {
  assert.ok(getContrastRatio('#000000', '#ffffff') >= 20.9);
  assert.equal(getContrastRatio('#334455', '#334455'), 1);
  assert.ok(getRelativeLuminance('#f5f5f5') > getRelativeLuminance('#111111'));
});

test('buildCustomThemeObject builds valid dark & light themes with scrim and optional ambient opt-out', () => {
  const darkTheme = buildCustomThemeObject({
    id: 'custom-forest',
    name: 'Forest night',
    cloth: '#10201a',
    thread: '#ece8dc',
    accent: '#d8a866',
    ambientKind: 'stitched-night-sky',
    backgroundImageDataUrl: 'data:image/jpeg;base64,abc123',
    createdAt: 1000,
    updatedAt: 2000,
  });

  assert.equal(darkTheme.id, 'custom-forest');
  assert.equal(darkTheme.colorScheme, 'dark');
  assert.equal(darkTheme.isCustom, true);
  assert.ok(darkTheme.background.scrim && darkTheme.background.scrim.startsWith('rgba('));
  assert.equal(darkTheme.dayShape.threadPalette.length, 6);
  assert.ok(getContrastRatio(darkTheme.craft.patch.actionFill, darkTheme.craft.patch.actionText) >= 4.5);

  const lightPlain = buildCustomThemeObject({
    id: 'custom-paper',
    name: 'Plain paper',
    cloth: '#eceae4',
    thread: '#22262e',
    accent: '#8a5d24',
    ambientKind: 'none',
  });
  assert.equal(lightPlain.colorScheme, 'light');
  assert.equal(lightPlain.background.scrim, null);
  assert.equal(lightPlain.animation.ambient, null);

  const normalized = normalizeTheme(lightPlain, darkTheme);
  assert.equal(normalized.id, 'custom-paper');
  assert.equal(normalized.isCustom, true);
  assert.equal(normalized.animation.ambient, null);
  assert.equal(normalized.craft.patch.actionFill, lightPlain.craft.patch.actionFill);
});

test('buildCustomThemeObject supports custom canvas decoration with strokes and stickers', () => {
  const customCanvas = buildCustomThemeObject({
    id: 'custom-doodle',
    name: 'Doodle cloth',
    cloth: '#1d222c',
    thread: '#efe9dc',
    accent: '#dfb56b',
    decorationMode: 'custom',
    ambientKind: 'pressed-botanicals',
    customStrokes: [
      {
        id: 'stroke-a',
        points: [
          [10, 12],
          [18, 22],
        ],
        color: 'threadGold',
        width: 2.5,
      },
    ],
    customStickers: [
      {
        id: 'sticker-a',
        kind: 'flower',
        x: 82,
        y: 16,
        scale: 1.15,
        tiltDeg: 10,
        color: 'thread',
      },
    ],
  });

  assert.equal(customCanvas.customMeta.decorationMode, 'custom');
  assert.equal(customCanvas.customMeta.builtInAmbientKind, 'pressed-botanicals');
  assert.equal(customCanvas.animation.ambient.kind, 'custom-canvas');
  assert.equal(customCanvas.animation.ambient.constellations, false);
  assert.equal(customCanvas.animation.ambient.customStrokes.length, 1);
  assert.equal(customCanvas.animation.ambient.customStickers.length, 1);

  const normalized = normalizeTheme(customCanvas, customCanvas);
  assert.equal(normalized.isCustom, true);
  assert.equal(normalized.animation.ambient.kind, 'custom-canvas');
  assert.equal(normalized.animation.ambient.customStickers[0].kind, 'flower');
  assert.equal(normalized.animation.ambient.motion, 'glimmer-motes');

  const plainWithFireflies = buildCustomThemeObject({
    id: 'custom-plain-fireflies',
    name: 'Plain fireflies',
    ambientKind: 'none',
    ambientMotion: 'fireflies',
  });
  assert.equal(plainWithFireflies.animation.ambient.kind, 'none');
  assert.equal(plainWithFireflies.animation.ambient.motion, 'fireflies');
  assert.equal(plainWithFireflies.customMeta.ambientMotion, 'fireflies');
});

test('generateRandomThemeInput produces legible harmonious palettes and valid themes', () => {
  let seed = 42;
  const pseudoRand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const validDecorations = new Set(CUSTOM_AMBIENT_OPTIONS.map((o) => o.id).filter((id) => id !== 'none'));
  const validMotions = new Set(BACKGROUND_ANIMATION_OPTIONS.map((o) => o.id).filter((id) => id !== 'none'));

  for (let i = 0; i < 30; i += 1) {
    const sample = generateRandomThemeInput(pseudoRand);
    assert.ok(sample.name.trim().length > 0);
    assert.match(sample.cloth, /^#[0-9a-f]{6}$/i);
    assert.match(sample.thread, /^#[0-9a-f]{6}$/i);
    assert.match(sample.accent, /^#[0-9a-f]{6}$/i);
    assert.match(sample.actionFill, /^#[0-9a-f]{6}$/i);
    assert.ok(
      getContrastRatio(sample.cloth, sample.thread) >= 4.5,
      `Expected contrast >= 4.5 for ${sample.thread} on ${sample.cloth}`,
    );
    assert.equal(validDecorations.has(sample.ambientKind), true);
    assert.equal(validMotions.has(sample.ambientMotion), true);

    const built = buildCustomThemeObject(sample);
    assert.equal(built.isCustom, true);
    assert.ok(getContrastRatio(built.craft.patch.actionFill, built.craft.patch.actionText) >= 4.5);
  }
});
