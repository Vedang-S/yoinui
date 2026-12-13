import { createContext, useContext } from 'react';

export const ThemeContext = createContext(null);

/**
 * Returns the active theme state (`{ theme, isLoading, storageError, retryLoad }`).
 */
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
