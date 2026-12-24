import { useEffect, useState } from 'react';

const DESKTOP_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

function readMatchesDesktop() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(DESKTOP_POINTER_QUERY).matches;
}

/**
 * Returns true on devices with a precise hovering pointer (mouse/trackpad) so
 * desktop-style transform bounding boxes can replace touch-only gestures.
 */
export function useIsDesktopPointer() {
  const [isDesktop, setIsDesktop] = useState(readMatchesDesktop);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia(DESKTOP_POINTER_QUERY);
    const handleChange = (event) => {
      setIsDesktop(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }

    return undefined;
  }, []);

  return isDesktop;
}
