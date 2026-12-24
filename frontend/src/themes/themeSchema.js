import {
  getDefaultMotionForAmbientKind,
  VALID_MOTION_IDS,
} from '../lib/skyAnimations.js';
import {
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
} from '../lib/stickers.js';

export const DEFAULT_THEME_ID = 'indigo-linen';

const COLOR_KEYS = [
  'clothShadow',
  'cloth',
  'clothLight',
  'thread',
  'threadSoft',
  'threadGold',
];

function isValidCssColor(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function mergeColorTokens(rawColors, fallbackColors) {
  const result = {};
  for (const key of COLOR_KEYS) {
    result[key] = isValidCssColor(rawColors?.[key])
      ? rawColors[key].trim()
      : fallbackColors[key];
  }
  return result;
}

function pickNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function pickUnitNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : fallback;
}

function pickNonEmptyString(value, fallback) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function normalizeThreadPalette(rawPalette, fallbackPalette) {
  const base = Array.isArray(fallbackPalette) ? fallbackPalette : [];
  if (!Array.isArray(rawPalette)) return base;

  const cleaned = rawPalette
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        item.id.trim() &&
        typeof item.color === 'string' &&
        item.color.trim(),
    )
    .map((item) => ({
      id: item.id.trim(),
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : item.id.trim(),
      color: item.color.trim(),
    }));

  return cleaned.length > 0 ? cleaned : base;
}

/**
 * Resolves a semantic `threadId` against the active theme's `threadPalette`,
 * safely falling back to `theme.colors.thread`.
 *
 * @param {object} theme
 * @param {string | null | undefined} threadId
 * @returns {string}
 */
export function resolveThreadColor(theme, threadId) {
  const palette = theme?.dayShape?.threadPalette;
  if (Array.isArray(palette) && threadId) {
    const match = palette.find((item) => item.id === threadId);
    if (match?.color) return match.color;
  }
  return theme?.colors?.thread ?? '#e8e0cf';
}

/**
 * Normalizes any theme configuration against a safe fallback theme so missing
 * tokens, malformed fields, or broken artwork paths never compromise contrast.
 *
 * @param {object | null | undefined} rawTheme
 * @param {object} fallbackTheme
 */
export function normalizeTheme(rawTheme, fallbackTheme) {
  if (!fallbackTheme || typeof fallbackTheme !== 'object') {
    throw new Error('normalizeTheme requires a valid fallbackTheme');
  }

  if (!rawTheme || typeof rawTheme !== 'object') {
    return fallbackTheme;
  }

  const colors = mergeColorTokens(rawTheme.colors, fallbackTheme.colors);

  const typography = {
    hand:
      typeof rawTheme.typography?.hand === 'string' && rawTheme.typography.hand.trim()
        ? rawTheme.typography.hand
        : fallbackTheme.typography.hand,
    display:
      typeof rawTheme.typography?.display === 'string' && rawTheme.typography.display.trim()
        ? rawTheme.typography.display
        : fallbackTheme.typography.display,
    ui:
      typeof rawTheme.typography?.ui === 'string' && rawTheme.typography.ui.trim()
        ? rawTheme.typography.ui
        : fallbackTheme.typography.ui,
  };

  const bgRaw = rawTheme.background ?? {};
  const bgFallback = fallbackTheme.background;
  const background = {
    image:
      bgRaw.image === null || typeof bgRaw.image === 'string'
        ? bgRaw.image
        : bgFallback.image,
    repeat: typeof bgRaw.repeat === 'string' ? bgRaw.repeat : bgFallback.repeat,
    size: typeof bgRaw.size === 'string' ? bgRaw.size : bgFallback.size,
    opacity:
      typeof bgRaw.opacity === 'number' && bgRaw.opacity >= 0 && bgRaw.opacity <= 1
        ? bgRaw.opacity
        : bgFallback.opacity,
    edgeFolds:
      typeof bgRaw.edgeFolds === 'boolean' ? bgRaw.edgeFolds : bgFallback.edgeFolds,
    scrim:
      bgRaw.scrim === null || typeof bgRaw.scrim === 'string'
        ? bgRaw.scrim
        : bgFallback.scrim,
  };

  const shapeRaw = rawTheme.dayShape ?? {};
  const shapeFallback = fallbackTheme.dayShape;
  const dayShape = {
    kind: typeof shapeRaw.kind === 'string' ? shapeRaw.kind : shapeFallback.kind,
    points:
      typeof shapeRaw.points === 'number' && shapeRaw.points >= 3
        ? shapeRaw.points
        : shapeFallback.points,
    innerRatio:
      typeof shapeRaw.innerRatio === 'number' &&
      shapeRaw.innerRatio > 0.1 &&
      shapeRaw.innerRatio < 0.9
        ? shapeRaw.innerRatio
        : shapeFallback.innerRatio,
    jitter:
      typeof shapeRaw.jitter === 'number' && shapeRaw.jitter >= 0 && shapeRaw.jitter <= 0.4
        ? shapeRaw.jitter
        : shapeFallback.jitter,
    rough: {
      ...shapeFallback.rough,
      ...(shapeRaw.rough && typeof shapeRaw.rough === 'object' ? shapeRaw.rough : {}),
    },
    emptyToday: {
      ...shapeFallback.emptyToday,
      ...(shapeRaw.emptyToday && typeof shapeRaw.emptyToday === 'object'
        ? shapeRaw.emptyToday
        : {}),
    },
    saved: {
      ...shapeFallback.saved,
      ...(shapeRaw.saved && typeof shapeRaw.saved === 'object' ? shapeRaw.saved : {}),
    },
    favourite: {
      ...shapeFallback.favourite,
      ...(shapeRaw.favourite && typeof shapeRaw.favourite === 'object'
        ? shapeRaw.favourite
        : {}),
    },
    threadPalette: normalizeThreadPalette(
      shapeRaw.threadPalette,
      shapeFallback.threadPalette,
    ),
    defaultThreadId: pickNonEmptyString(
      shapeRaw.defaultThreadId,
      shapeFallback.defaultThreadId ?? 'linen',
    ),
  };

  const craftRaw = rawTheme.craft ?? {};
  const craftFallback = fallbackTheme.craft;
  const patchRaw = craftRaw.patch && typeof craftRaw.patch === 'object' ? craftRaw.patch : {};
  const patchFallback = craftFallback.patch;
  const craft = {
    headerTiltDeg: pickNumber(craftRaw.headerTiltDeg, craftFallback.headerTiltDeg),
    promptTiltDeg: pickNumber(craftRaw.promptTiltDeg, craftFallback.promptTiltDeg),
    actionTiltDeg: pickNumber(craftRaw.actionTiltDeg, craftFallback.actionTiltDeg),
    noteTiltDeg: pickNumber(craftRaw.noteTiltDeg, craftFallback.noteTiltDeg),
    starNoteTiltDeg: pickNumber(craftRaw.starNoteTiltDeg, craftFallback.starNoteTiltDeg),
    patch: {
      ...patchFallback,
      ...patchRaw,
      kind: pickNonEmptyString(patchRaw.kind, patchFallback.kind),
      brushStyle: pickNonEmptyString(patchRaw.brushStyle, patchFallback.brushStyle),
      roughness: pickNumber(patchRaw.roughness, patchFallback.roughness),
      bowing: pickNumber(patchRaw.bowing, patchFallback.bowing),
      organicWobble: pickNumber(patchRaw.organicWobble, patchFallback.organicWobble),
      washOpacity: pickUnitNumber(patchRaw.washOpacity, patchFallback.washOpacity),
      bleedOpacity: pickUnitNumber(patchRaw.bleedOpacity, patchFallback.bleedOpacity),
      brushOpacity: pickUnitNumber(patchRaw.brushOpacity, patchFallback.brushOpacity),
      whisperOpacity: pickUnitNumber(patchRaw.whisperOpacity, patchFallback.whisperOpacity),
      actionFill:
        typeof patchRaw.actionFill === 'string' && patchRaw.actionFill.trim()
          ? patchRaw.actionFill.trim()
          : (patchFallback.actionFill ?? null),
      actionText:
        typeof patchRaw.actionText === 'string' && patchRaw.actionText.trim()
          ? patchRaw.actionText.trim()
          : (patchFallback.actionText ?? null),
      image:
        patchRaw.image === null || typeof patchRaw.image === 'string'
          ? patchRaw.image
          : patchFallback.image,
    },
    underline: {
      ...craftFallback.underline,
      ...(craftRaw.underline && typeof craftRaw.underline === 'object'
        ? craftRaw.underline
        : {}),
    },
  };

  const friendsMark = {
    ...fallbackTheme.friendsMark,
    ...(rawTheme.friendsMark && typeof rawTheme.friendsMark === 'object'
      ? rawTheme.friendsMark
      : {}),
  };

  const animRaw = rawTheme.animation ?? {};
  const animFallback = fallbackTheme.animation;
  let ambient = null;
  if (animRaw.ambient !== null) {
    const ambFallback = animFallback.ambient;
    const ambRaw =
      animRaw.ambient && typeof animRaw.ambient === 'object' ? animRaw.ambient : null;

    if (ambFallback || ambRaw) {
      const base = ambFallback ?? {};
      const over = ambRaw ?? {};
      const opMin = pickUnitNumber(
        over.constellationOpacityMin,
        base.constellationOpacityMin ?? 0.13,
      );
      const opMax = Math.max(
        opMin,
        pickUnitNumber(
          over.constellationOpacityMax,
          base.constellationOpacityMax ?? 0.31,
        ),
      );
      const durMin =
        typeof over.shootingStarMinDurationMs === 'number' &&
        Number.isFinite(over.shootingStarMinDurationMs) &&
        over.shootingStarMinDurationMs >= 800
          ? over.shootingStarMinDurationMs
          : (base.shootingStarMinDurationMs ?? 1900);
      const durMax = Math.max(
        durMin,
        typeof over.shootingStarMaxDurationMs === 'number' &&
          Number.isFinite(over.shootingStarMaxDurationMs) &&
          over.shootingStarMaxDurationMs >= durMin
          ? over.shootingStarMaxDurationMs
          : (base.shootingStarMaxDurationMs ?? 3000),
      );
      const colorTokens =
        Array.isArray(over.shootingStarColorTokens) &&
        over.shootingStarColorTokens.every((t) => typeof t === 'string' && t.trim())
          ? over.shootingStarColorTokens.map((t) => t.trim())
          : (base.shootingStarColorTokens ?? ['thread', 'threadGold', 'threadSoft']);

      const kind = pickNonEmptyString(over.kind, base.kind ?? 'stitched-night-sky');
      const motion =
        typeof over.motion === 'string' && VALID_MOTION_IDS.has(over.motion)
          ? over.motion
          : over.kind && over.kind !== base.kind
            ? getDefaultMotionForAmbientKind(kind)
            : typeof base.motion === 'string' && VALID_MOTION_IDS.has(base.motion)
              ? base.motion
              : getDefaultMotionForAmbientKind(kind);

      ambient = {
        ...base,
        ...over,
        kind,
        motion,
        constellations:
          typeof over.constellations === 'boolean'
            ? over.constellations
            : (base.constellations ?? true),
        constellationOpacityMin: opMin,
        constellationOpacityMax: opMax,
        constellationCycleMs:
          typeof over.constellationCycleMs === 'number' &&
          Number.isFinite(over.constellationCycleMs) &&
          over.constellationCycleMs >= 8000
            ? over.constellationCycleMs
            : (base.constellationCycleMs ?? base.constellationDriftMs ?? 30000),
        constellationDriftMs:
          typeof over.constellationDriftMs === 'number' &&
          Number.isFinite(over.constellationDriftMs) &&
          over.constellationDriftMs >= 4000
            ? over.constellationDriftMs
            : (base.constellationDriftMs ?? 24000),
        starfieldCount:
          typeof over.starfieldCount === 'number' &&
          Number.isFinite(over.starfieldCount) &&
          over.starfieldCount >= 0 &&
          over.starfieldCount <= 120
            ? Math.round(over.starfieldCount)
            : (base.starfieldCount ?? 42),
        crescentMoon:
          typeof over.crescentMoon === 'boolean'
            ? over.crescentMoon
            : (base.crescentMoon ?? true),
        moonPhase:
          typeof over.moonPhase === 'boolean'
            ? over.moonPhase
            : typeof over.crescentMoon === 'boolean'
              ? over.crescentMoon
              : (base.moonPhase ?? base.crescentMoon ?? true),
        shootingStars:
          typeof over.shootingStars === 'boolean'
            ? over.shootingStars
            : (base.shootingStars ?? true),
        shootingStarIntervalMs:
          typeof over.shootingStarIntervalMs === 'number' &&
          Number.isFinite(over.shootingStarIntervalMs) &&
          over.shootingStarIntervalMs > 2000
            ? over.shootingStarIntervalMs
            : (base.shootingStarIntervalMs ?? 11000),
        shootingStarMinDurationMs: durMin,
        shootingStarMaxDurationMs: durMax,
        shootingStarColorTokens: colorTokens,
        personalConstellation:
          typeof over.personalConstellation === 'boolean'
            ? over.personalConstellation
            : (base.personalConstellation ?? true),
        personalThreadOpacity: pickUnitNumber(
          over.personalThreadOpacity,
          base.personalThreadOpacity ?? 0.22,
        ),
        personalThreadColorToken: pickNonEmptyString(
          over.personalThreadColorToken,
          base.personalThreadColorToken ?? 'threadSoft',
        ),
        parallaxDepth:
          typeof over.parallaxDepth === 'number' &&
          Number.isFinite(over.parallaxDepth) &&
          over.parallaxDepth >= 0 &&
          over.parallaxDepth <= 2
            ? over.parallaxDepth
            : (base.parallaxDepth ?? 1),
        accentColorToken: pickNonEmptyString(
          over.accentColorToken,
          base.accentColorToken ?? 'threadGold',
        ),
        customStrokes: normalizeScrapbookStrokes(
          over.customStrokes ?? base.customStrokes,
        ),
        customStickers: normalizeScrapbookStickers(
          over.customStickers ?? base.customStickers,
        ),
      };
    }
  }

  const animation = {
    stitchDurationMs:
      typeof animRaw.stitchDurationMs === 'number' && animRaw.stitchDurationMs > 0
        ? animRaw.stitchDurationMs
        : animFallback.stitchDurationMs,
    subtleTransitionMs:
      typeof animRaw.subtleTransitionMs === 'number' && animRaw.subtleTransitionMs >= 0
        ? animRaw.subtleTransitionMs
        : animFallback.subtleTransitionMs,
    ambient,
  };

  return {
    id:
      typeof rawTheme.id === 'string' && rawTheme.id.trim()
        ? rawTheme.id.trim()
        : fallbackTheme.id,
    name:
      typeof rawTheme.name === 'string' && rawTheme.name.trim()
        ? rawTheme.name.trim()
        : fallbackTheme.name,
    colorScheme:
      rawTheme.colorScheme === 'light' || rawTheme.colorScheme === 'dark'
        ? rawTheme.colorScheme
        : fallbackTheme.colorScheme,
    isCustom: Boolean(rawTheme.isCustom),
    ...(rawTheme.customMeta && typeof rawTheme.customMeta === 'object'
      ? { customMeta: { ...rawTheme.customMeta } }
      : {}),
    ...(typeof rawTheme.createdAt === 'number'
      ? { createdAt: rawTheme.createdAt }
      : {}),
    ...(typeof rawTheme.updatedAt === 'number'
      ? { updatedAt: rawTheme.updatedAt }
      : {}),
    colors,
    typography,
    background,
    dayShape,
    craft,
    friendsMark,
    animation,
  };
}

/**
 * Applies the active theme's tokens to :root CSS custom properties and syncs
 * browser theme-color metadata.
 *
 * @param {object} theme
 */
export function applyThemeToDocument(theme) {
  if (typeof document === 'undefined' || !theme) return;

  const root = document.documentElement;
  const { colors, typography, craft, animation, colorScheme } = theme;

  root.style.setProperty('--cloth-shadow', colors.clothShadow);
  root.style.setProperty('--cloth', colors.cloth);
  root.style.setProperty('--cloth-light', colors.clothLight);
  root.style.setProperty('--thread', colors.thread);
  root.style.setProperty('--thread-soft', colors.threadSoft);
  root.style.setProperty('--thread-gold', colors.threadGold);

  root.style.setProperty('--font-hand', typography.hand);
  root.style.setProperty('--font-display', typography.display);
  root.style.setProperty('--font-ui', typography.ui);

  root.style.setProperty('--tilt-header', `${craft.headerTiltDeg}deg`);
  root.style.setProperty('--tilt-prompt', `${craft.promptTiltDeg}deg`);
  root.style.setProperty('--tilt-action', `${craft.actionTiltDeg}deg`);
  root.style.setProperty('--tilt-note', `${craft.noteTiltDeg}deg`);
  root.style.setProperty('--tilt-star-note', `${craft.starNoteTiltDeg}deg`);
  root.style.setProperty(
    '--patch-action-text',
    craft.patch?.actionText ?? colors.threadGold,
  );

  root.style.setProperty('--motion-subtle', `${animation.subtleTransitionMs}ms`);
  root.style.setProperty('--motion-stitch', `${animation.stitchDurationMs}ms`);
  root.style.colorScheme = colorScheme;

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', colors.cloth);
  }
}
