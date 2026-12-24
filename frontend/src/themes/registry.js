import indigoLinenFallback from './indigo-linen/theme.js';
import { DEFAULT_THEME_ID, normalizeTheme } from './themeSchema.js';

const themeModules = import.meta.glob('./*/theme.js', { eager: true });

const builtInThemes = new Map();

for (const mod of Object.values(themeModules)) {
  const rawTheme = mod?.default;
  if (rawTheme && typeof rawTheme.id === 'string' && rawTheme.id.trim()) {
    const normalized = normalizeTheme(rawTheme, indigoLinenFallback);
    builtInThemes.set(normalized.id, normalized);
  }
}

if (!builtInThemes.has(DEFAULT_THEME_ID)) {
  builtInThemes.set(DEFAULT_THEME_ID, indigoLinenFallback);
}

/**
 * Returns the normalized default built-in theme.
 */
export function getDefaultTheme() {
  return builtInThemes.get(DEFAULT_THEME_ID) ?? indigoLinenFallback;
}

/**
 * Resolves a theme by ID from built-in themes or an optional custom themes map,
 * safely falling back to the default theme if not found.
 *
 * @param {string | null | undefined} themeId
 * @param {Map<string, object> | Record<string, object>} [customThemes]
 */
export function getTheme(themeId, customThemes) {
  const fallback = getDefaultTheme();
  if (!themeId) return fallback;

  if (customThemes instanceof Map && customThemes.has(themeId)) {
    return normalizeTheme({ ...customThemes.get(themeId), isCustom: true }, fallback);
  }

  if (customThemes && !(customThemes instanceof Map) && customThemes[themeId]) {
    return normalizeTheme({ ...customThemes[themeId], isCustom: true }, fallback);
  }

  return builtInThemes.get(themeId) ?? fallback;
}

/**
 * Lists all registered themes (built-in plus optional custom themes).
 *
 * @param {Map<string, object> | Record<string, object>} [customThemes]
 */
export function listThemes(customThemes) {
  const all = new Map(builtInThemes);
  const fallback = getDefaultTheme();

  if (customThemes instanceof Map) {
    for (const [id, raw] of customThemes.entries()) {
      all.set(id, normalizeTheme({ ...raw, isCustom: true }, fallback));
    }
  } else if (customThemes && typeof customThemes === 'object') {
    for (const [id, raw] of Object.entries(customThemes)) {
      all.set(id, normalizeTheme({ ...raw, isCustom: true }, fallback));
    }
  }

  return Array.from(all.values());
}

/**
 * Checks whether a theme ID is registered.
 *
 * @param {string} themeId
 * @param {Map<string, object> | Record<string, object>} [customThemes]
 */
export function hasTheme(themeId, customThemes) {
  if (!themeId) return false;
  if (builtInThemes.has(themeId)) return true;
  if (customThemes instanceof Map) return customThemes.has(themeId);
  if (customThemes && typeof customThemes === 'object') {
    return Boolean(customThemes[themeId]);
  }
  return false;
}
