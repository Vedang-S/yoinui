import { useCallback, useEffect, useState } from 'react';
import { getFavouriteThemeId, getMonthThemeId } from '../db/database.js';
import { getDefaultTheme, getTheme } from './registry.js';
import { applyThemeToDocument } from './themeSchema.js';
import { ThemeContext } from './useTheme.js';

export function ThemeProvider({ monthKey, children }) {
  const [theme, setTheme] = useState(() => getDefaultTheme());
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const retryLoad = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function resolveActiveTheme() {
      setIsLoading(true);
      setStorageError(null);

      try {
        const monthThemeId = monthKey ? await getMonthThemeId(monthKey) : null;
        const resolvedId = monthThemeId ?? (await getFavouriteThemeId());
        if (cancelled) return;

        setTheme(getTheme(resolvedId));
      } catch (err) {
        if (cancelled) return;
        setTheme(getDefaultTheme());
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
  }, [monthKey, reloadNonce]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isLoading,
        storageError,
        retryLoad,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
