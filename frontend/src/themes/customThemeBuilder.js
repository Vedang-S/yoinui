import {
  ensureVisibleInkColor,
  getContrastRatio,
  getRelativeLuminance,
  mixHex,
  parseHexRgb,
  rgbToHex,
} from '../lib/colorContrast.js';
import {
  BACKGROUND_ANIMATION_OPTIONS,
  getDefaultMotionForAmbientKind,
  VALID_MOTION_IDS,
} from '../lib/skyAnimations.js';
import { BUILTIN_DECORATION_OPTIONS } from '../lib/skyDecorations.js';
import {
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
} from '../lib/stickers.js';

export { getContrastRatio, getRelativeLuminance, mixHex, parseHexRgb };

export const CUSTOM_AMBIENT_OPTIONS = BUILTIN_DECORATION_OPTIONS;

export const DEFAULT_CUSTOM_THEME_INPUT = {
  name: '',
  cloth: '#1b2621',
  thread: '#ece7da',
  accent: '#d6a46c',
  actionFill: '#d6a46c',
  decorationMode: 'builtin',
  ambientKind: 'stitched-night-sky',
  ambientMotion: 'shooting-stars',
  customStrokes: [],
  customStickers: [],
  backgroundImageDataUrl: null,
};

const RANDOM_CLOTH_ADJECTIVES = [
  'Cedar',
  'Mulberry',
  'Oatmeal',
  'Pine',
  'Tide',
  'Amber',
  'Plum',
  'Sable',
  'Clover',
  'Moss',
  'Velvet',
  'Indigo',
  'Saffron',
  'Slate',
  'Willow',
  'Bramble',
  'Dusk',
  'Honey',
  'Juniper',
  'Ash',
];

const RANDOM_CLOTH_NOUNS = [
  'Loom',
  'Dusk',
  'Paper',
  'Hearth',
  'Lantern',
  'Linen',
  'Twine',
  'Meadow',
  'Rain',
  'Quilt',
  'Stitch',
  'Weave',
  'Shawl',
  'Tea',
  'Window',
  'Cove',
];

function hslToHex(hDeg, sPct, lPct) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r;
  let g;
  let b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex({
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  });
}

function pickRandom(list, rand) {
  return list[Math.floor(rand() * list.length) % list.length];
}

/**
 * Generates a harmonious, contrast-checked random custom cloth combination
 * (dark hand-dyed or warm light paper cloth, legible thread ink, accent,
 * button wash, built-in decoration, living animation, and poetic name).
 *
 * @param {() => number} [rand]
 */
export function generateRandomThemeInput(rand = Math.random) {
  const isDark = rand() < 0.55;
  const baseHue = Math.floor(rand() * 360);
  const clothSat = isDark ? 14 + Math.floor(rand() * 28) : 12 + Math.floor(rand() * 22);
  const clothLight = isDark ? 10 + Math.floor(rand() * 11) : 84 + Math.floor(rand() * 9);
  const cloth = hslToHex(baseHue, clothSat, clothLight);

  const threadCandidate = isDark
    ? hslToHex(baseHue + (rand() < 0.5 ? 25 : -25), 18 + Math.floor(rand() * 16), 90 + Math.floor(rand() * 5))
    : hslToHex(baseHue + (rand() < 0.5 ? -18 : 18), 16 + Math.floor(rand() * 14), 15 + Math.floor(rand() * 7));
  const thread =
    getContrastRatio(cloth, threadCandidate) >= 6.0
      ? threadCandidate
      : isDark
        ? '#eee8dc'
        : '#24201c';

  // Pick a warm or complementary muted accent hue
  const accentOffset = rand() < 0.5 ? 36 + rand() * 48 : 145 + rand() * 70;
  const accentHue = (baseHue + accentOffset) % 360;
  const rawAccent = isDark
    ? hslToHex(accentHue, 42 + Math.floor(rand() * 24), 66 + Math.floor(rand() * 14))
    : hslToHex(accentHue, 38 + Math.floor(rand() * 24), 34 + Math.floor(rand() * 12));
  const accent = ensureVisibleInkColor(rawAccent, cloth, 3.8);

  const useAccentForButton = rand() < 0.72;
  let actionFill = useAccentForButton
    ? accent
    : isDark
      ? hslToHex(baseHue + 18, 28, 76)
      : hslToHex(baseHue - 12, 24, 24);
  if (getContrastRatio(cloth, actionFill) < 1.8) {
    actionFill = ensureVisibleInkColor(actionFill, cloth, 2.8);
  }

  const decorationPool = CUSTOM_AMBIENT_OPTIONS.filter((opt) => opt.id !== 'none');
  const motionPool = BACKGROUND_ANIMATION_OPTIONS.filter((opt) => opt.id !== 'none');
  const ambientKind = pickRandom(decorationPool, rand).id;
  const ambientMotion = pickRandom(motionPool, rand).id;

  const adj = pickRandom(RANDOM_CLOTH_ADJECTIVES, rand);
  let noun = pickRandom(RANDOM_CLOTH_NOUNS, rand);
  if (noun.toLowerCase() === adj.toLowerCase()) {
    noun = RANDOM_CLOTH_NOUNS[0];
  }

  return {
    name: `${adj} ${noun}`,
    cloth,
    thread,
    accent,
    actionFill,
    ambientKind,
    ambientMotion,
  };
}

/**
 * Generates a unique custom theme ID suitable for Dexie & backups.
 */
export function createCustomThemeId(nowMs = Date.now()) {
  const rand = Math.floor(Math.random() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `custom-${nowMs.toString(36)}-${rand}`;
}

function pickActionText(actionFill, cloth, thread) {
  const clothContrast = getContrastRatio(actionFill, cloth);
  const threadContrast = getContrastRatio(actionFill, thread);
  if (clothContrast >= 4.5 && clothContrast >= threadContrast) return cloth;
  if (threadContrast >= 4.5) return thread;
  const light = '#f6f3ec';
  const dark = '#1b1d22';
  return getContrastRatio(actionFill, light) >= getContrastRatio(actionFill, dark)
    ? light
    : dark;
}

/**
 * Builds a complete, schema-compatible custom user theme object from simple
 * user inputs, automatically deriving harmonious folds, secondary inks,
 * contrast-safe action text, thread palette, and protective image scrim.
 */
export function buildCustomThemeObject({
  id,
  name,
  cloth = DEFAULT_CUSTOM_THEME_INPUT.cloth,
  thread = DEFAULT_CUSTOM_THEME_INPUT.thread,
  accent = DEFAULT_CUSTOM_THEME_INPUT.accent,
  actionFill,
  decorationMode,
  ambientKind = 'stitched-night-sky',
  ambientMotion,
  customStrokes = [],
  customStickers = [],
  backgroundImageDataUrl = null,
  createdAt = Date.now(),
  updatedAt = createdAt,
}) {
  const safeName =
    typeof name === 'string' && name.trim() ? name.trim() : 'Custom cloth';
  const safeCloth = rgbToHex(parseHexRgb(cloth));
  const safeThread = rgbToHex(parseHexRgb(thread));
  const safeAccent = rgbToHex(parseHexRgb(accent));
  const isLight = getRelativeLuminance(safeCloth) > 0.45;
  const colorScheme = isLight ? 'light' : 'dark';

  const clothLight = isLight
    ? mixHex(safeCloth, '#000000', 0.06)
    : mixHex(safeCloth, '#ffffff', 0.07);
  const clothShadow = isLight
    ? mixHex(safeCloth, '#3d3428', 0.24)
    : mixHex(safeCloth, '#000000', 0.56);
  const threadSoft = mixHex(safeThread, safeCloth, 0.34);

  const safeActionFill = actionFill
    ? rgbToHex(parseHexRgb(actionFill))
    : isLight
      ? safeThread
      : safeAccent;
  const actionText = pickActionText(safeActionFill, safeCloth, safeThread);

  const hasImage =
    typeof backgroundImageDataUrl === 'string' && backgroundImageDataUrl.trim().length > 0;
  const scrimRgb = parseHexRgb(safeCloth);
  const scrim = hasImage
    ? `rgba(${scrimRgb.r}, ${scrimRgb.g}, ${scrimRgb.b}, ${isLight ? 0.62 : 0.58})`
    : null;

  const resolvedDecorationMode =
    decorationMode === 'custom' || (!decorationMode && ambientKind === 'custom-canvas')
      ? 'custom'
      : 'builtin';
  const builtInAmbientKind =
    ambientKind === 'custom-canvas' ? 'stitched-night-sky' : ambientKind;
  const safeStrokes = normalizeScrapbookStrokes(customStrokes);
  const safeStickers = normalizeScrapbookStickers(customStickers);
  const effectiveKind =
    resolvedDecorationMode === 'custom' ? 'custom-canvas' : builtInAmbientKind;
  const resolvedMotion =
    typeof ambientMotion === 'string' && VALID_MOTION_IDS.has(ambientMotion)
      ? ambientMotion
      : getDefaultMotionForAmbientKind(effectiveKind);

  const ambient =
    resolvedDecorationMode === 'custom'
      ? {
          kind: 'custom-canvas',
          motion: resolvedMotion,
          constellations: false,
          shootingStars: resolvedMotion === 'shooting-stars',
          crescentMoon: false,
          moonPhase: false,
          personalConstellation: true,
          personalThreadOpacity: isLight ? 0.3 : 0.22,
          personalThreadColorToken: 'threadSoft',
          parallaxDepth: 0.8,
          accentColorToken: 'threadGold',
          customStrokes: safeStrokes,
          customStickers: safeStickers,
        }
      : builtInAmbientKind === 'none'
        ? resolvedMotion === 'none'
          ? null
          : {
              kind: 'none',
              motion: resolvedMotion,
              constellations: false,
              shootingStars: resolvedMotion === 'shooting-stars',
              crescentMoon: false,
              moonPhase: false,
              personalConstellation: true,
              personalThreadOpacity: isLight ? 0.3 : 0.22,
              personalThreadColorToken: 'threadSoft',
              parallaxDepth: 0.6,
              accentColorToken: 'threadGold',
            }
        : {
            kind: builtInAmbientKind,
            motion: resolvedMotion,
            constellations: true,
            constellationOpacityMin: isLight ? 0.28 : 0.16,
            constellationOpacityMax: isLight ? 0.5 : 0.38,
            constellationCycleMs: 30000,
            constellationDriftMs: 24000,
            starfieldCount: builtInAmbientKind === 'pressed-botanicals' ? 28 : 36,
            crescentMoon: builtInAmbientKind === 'stitched-night-sky',
            moonPhase: builtInAmbientKind === 'stitched-night-sky',
            shootingStars: resolvedMotion === 'shooting-stars',
            shootingStarIntervalMs: 9500,
            shootingStarMinDurationMs: 1800,
            shootingStarMaxDurationMs: 2900,
            shootingStarColorTokens: ['thread', 'threadGold', 'threadSoft'],
            personalConstellation: true,
            personalThreadOpacity: isLight ? 0.3 : 0.22,
            personalThreadColorToken:
              builtInAmbientKind === 'cocoa-hearth' ? 'threadGold' : 'threadSoft',
            parallaxDepth: 1,
            accentColorToken: 'threadGold',
          };

  return {
    id: id || createCustomThemeId(updatedAt),
    name: safeName,
    colorScheme,
    isCustom: true,
    createdAt,
    updatedAt,
    customMeta: {
      cloth: safeCloth,
      thread: safeThread,
      accent: safeAccent,
      actionFill: safeActionFill,
      decorationMode: resolvedDecorationMode,
      ambientKind: effectiveKind,
      builtInAmbientKind,
      ambientMotion: resolvedMotion,
      customStrokes: safeStrokes,
      customStickers: safeStickers,
      backgroundImageDataUrl: hasImage ? backgroundImageDataUrl.trim() : null,
    },
    colors: {
      clothShadow,
      cloth: safeCloth,
      clothLight,
      thread: safeThread,
      threadSoft,
      threadGold: safeAccent,
    },
    typography: {
      hand: "'Reenie Beanie', 'Alegreya', Georgia, cursive",
      display: "'Alegreya', Georgia, serif",
      ui: "'Alegreya Sans', system-ui, sans-serif",
    },
    background: {
      image: hasImage ? backgroundImageDataUrl.trim() : null,
      repeat: hasImage ? 'no-repeat' : 'repeat',
      size: hasImage ? 'cover' : '240px 240px',
      opacity: hasImage ? 0.85 : 0.9,
      edgeFolds: true,
      scrim,
    },
    dayShape: {
      kind: 'stitched-star',
      points: 5,
      innerRatio: 0.43,
      jitter: 0.16,
      rough: {
        roughness: 2.0,
        bowing: 1.7,
        disableMultiStroke: false,
        preserveVertices: false,
      },
      emptyToday: {
        strokeToken: 'threadGold',
        strokeWidth: 1.75,
        dashArray: '5 4',
        fill: 'none',
      },
      saved: {
        strokeToken: 'thread',
        strokeWidth: 1.6,
        fillToken: 'thread',
        fillStyle: 'hachure',
      },
      favourite: {
        strokeToken: 'threadGold',
        fillToken: 'threadGold',
      },
      threadPalette: isLight
        ? [
            { id: 'linen', label: 'Ink', color: safeThread },
            { id: 'gold', label: 'Accent', color: safeAccent },
            { id: 'rose', label: 'Rose', color: '#9e4b4c' },
            { id: 'sage', label: 'Sage', color: '#456b54' },
            { id: 'mist', label: 'Dusk', color: '#3b6282' },
            { id: 'clay', label: 'Clay', color: '#9e512e' },
          ]
        : [
            { id: 'linen', label: 'Thread', color: safeThread },
            { id: 'gold', label: 'Accent', color: safeAccent },
            { id: 'rose', label: 'Dusty rose', color: '#d89b96' },
            { id: 'sage', label: 'Sage', color: '#9ab8a4' },
            { id: 'mist', label: 'Dusk blue', color: '#96b7d4' },
            { id: 'clay', label: 'Clay', color: '#d6926a' },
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
        whisperOpacity: isLight ? 0.14 : 0.09,
        actionFill: safeActionFill,
        actionText,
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
    friendsMark: {
      kind: 'running-stitch-dot',
      strokeToken: 'threadSoft',
    },
    animation: {
      stitchDurationMs: 750,
      subtleTransitionMs: 180,
      ambient,
    },
  };
}

/**
 * Resizes a user-uploaded background image via Canvas into a compact offline
 * JPEG data URL (max 1200px) so custom themes remain fast and backup-friendly.
 *
 * @param {File} file
 * @returns {Promise<string>}
 */
export async function prepareThemeBackgroundImage(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Choose an image file (JPG, PNG, or WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image.'));
      el.src = objectUrl;
    });

    const maxEdge = 1200;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not available in this browser.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
