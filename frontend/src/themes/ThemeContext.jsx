import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteCustomTheme,
  getAmbientMotionOverride,
  getFavouriteThemeId,
  getMonthThemeId,
  listCustomThemes,
  saveAmbientMotionOverride,
  saveCustomTheme,
  saveFavouriteThemeId,
  saveMonthThemeId,
} from '../db/database.js';
import { getDefaultTheme, getTheme, listThemes } from './registry.js';
import { applyThemeToDocument } from './themeSchema.js';
import { ThemeContext } from './useTheme.js';

export function ThemeProvider({ monthKey, children }) {
  const [theme, setTheme] = useState(() => getDefaultTheme());
  const [customThemes, setCustomThemes] = useState([]);
  const [favouriteThemeId, setFavouriteThemeId] = useState(null);
  const [ambientMotionOverride, setAmbientMotionOverrideState] = useState(null);
  const [hasMonthOverride, setHasMonthOverride] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [themeTransition, setThemeTransition] = useState(null);

  const hasHydratedRef = useRef(false);
  const currentThemeRef = useRef(theme);
  const transitionSeqRef = useRef(0);
  const transitionTimerRef = useRef(null);

  const customThemesMap = useMemo(
    () => new Map(customThemes.map((item) => [item.id, item])),
    [customThemes],
  );

  const availableThemes = useMemo(
    () => listThemes(customThemesMap),
    [customThemesMap],
  );

  const commitTheme = useCallback((nextTheme, { animate = true } = {}) => {
    const previous = currentThemeRef.current;
    const isDifferent =
      previous &&
      (previous.id !== nextTheme.id ||
        previous.updatedAt !== nextTheme.updatedAt);

    if (animate && hasHydratedRef.current && isDifferent) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

      if (!reducedMotion) {
        transitionSeqRef.current += 1;
        const seqId = transitionSeqRef.current;
        setThemeTransition({ id: seqId, fromTheme: previous });
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = setTimeout(() => {
          setThemeTransition((current) =>
            current?.id === seqId ? null : current,
          );
        }, 700);
      }
    }

    currentThemeRef.current = nextTheme;
    setTheme(nextTheme);
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const retryLoad = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const setMonthTheme = useCallback(
    async (themeId, overrideCustomMap) => {
      const map = overrideCustomMap ?? customThemesMap;
      const nextTheme = getTheme(themeId, map);
      commitTheme(nextTheme, { animate: true });
      setHasMonthOverride(true);
      if (monthKey) {
        await saveMonthThemeId(monthKey, nextTheme.id);
      }
    },
    [commitTheme, customThemesMap, monthKey],
  );

  const setAmbientMotionOverride = useCallback(async (motionId) => {
    const normalized =
      typeof motionId === 'string' && motionId.trim() ? motionId.trim() : null;
    setAmbientMotionOverrideState(normalized);
    await saveAmbientMotionOverride(normalized);
  }, []);

  const setFavouriteTheme = useCallback(
    async (themeId, overrideCustomMap) => {
      const map = overrideCustomMap ?? customThemesMap;
      const nextTheme = getTheme(themeId, map);
      setFavouriteThemeId(nextTheme.id);
      await saveFavouriteThemeId(nextTheme.id);
      if (!hasMonthOverride) {
        commitTheme(nextTheme, { animate: true });
      }
    },
    [commitTheme, customThemesMap, hasMonthOverride],
  );

  const saveUserTheme = useCallback(
    async (themeObj, { applyToMonth = true, setAsDefault = false } = {}) => {
      const savedRecord = await saveCustomTheme(themeObj);
      const nextList = await listCustomThemes();
      const nextMap = new Map(nextList.map((item) => [item.id, item]));
      setCustomThemes(nextList);

      const normalized = getTheme(savedRecord.id, nextMap);
      if (applyToMonth && monthKey) {
        await saveMonthThemeId(monthKey, normalized.id);
        setHasMonthOverride(true);
        commitTheme(normalized, { animate: true });
      } else if (currentThemeRef.current?.id === normalized.id) {
        commitTheme(normalized, { animate: true });
      }

      if (setAsDefault) {
        await saveFavouriteThemeId(normalized.id);
        setFavouriteThemeId(normalized.id);
      }

      return normalized;
    },
    [commitTheme, monthKey],
  );

  const deleteUserTheme = useCallback(
    async (themeId) => {
      await deleteCustomTheme(themeId);
      const nextList = await listCustomThemes();
      const nextMap = new Map(nextList.map((item) => [item.id, item]));
      setCustomThemes(nextList);

      let nextFav = favouriteThemeId;
      if (favouriteThemeId === themeId) {
        nextFav = null;
        await saveFavouriteThemeId('');
        setFavouriteThemeId(null);
      }

      if (currentThemeRef.current?.id === themeId) {
        const fallback = getTheme(nextFav, nextMap);
        commitTheme(fallback, { animate: true });
      }
    },
    [commitTheme, favouriteThemeId],
  );

  useEffect(() => {
    let cancelled = false;

    async function resolveActiveTheme() {
      setIsLoading(true);
      setStorageError(null);

      try {
        const [monthThemeId, favThemeId, customList, motionOverride] = await Promise.all([
          monthKey ? getMonthThemeId(monthKey) : Promise.resolve(null),
          getFavouriteThemeId(),
          listCustomThemes(),
          getAmbientMotionOverride(),
        ]);
        if (cancelled) return;

        const map = new Map(customList.map((item) => [item.id, item]));
        setCustomThemes(customList);
        setFavouriteThemeId(favThemeId || null);
        setAmbientMotionOverrideState(motionOverride || null);
        setHasMonthOverride(Boolean(monthThemeId));

        const resolved = getTheme(monthThemeId ?? favThemeId, map);
        commitTheme(resolved, { animate: hasHydratedRef.current });
        hasHydratedRef.current = true;
      } catch (err) {
        if (cancelled) return;
        commitTheme(getDefaultTheme(), { animate: false });
        hasHydratedRef.current = true;
        setHasMonthOverride(false);
        setStorageError(
          err instanceof Error ? err.message : 'Unable to read saved sky settings.',
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    resolveActiveTheme();

    return () => {
      cancelled = true;
    };
  }, [commitTheme, monthKey, reloadNonce]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        availableThemes,
        customThemes,
        favouriteThemeId,
        ambientMotionOverride,
        themeTransition,
        isLoading,
        storageError,
        retryLoad,
        setMonthTheme,
        setFavouriteTheme,
        setAmbientMotionOverride,
        saveUserTheme,
        deleteUserTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
