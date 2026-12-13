import { useEffect, useState } from 'react';
import { getKeepsakeDate, msUntilNextRollover } from '../lib/keepsakeDate.js';

/**
 * Returns today's keepsake date (respecting the 4am local grace window)
 * and keeps it up to date across the 4am rollover, tab focus, or clock changes.
 */
export function useKeepsakeToday() {
  const [today, setToday] = useState(() => getKeepsakeDate());

  useEffect(() => {
    let timerId;

    const refreshIfChanged = () => {
      const next = getKeepsakeDate();
      setToday((prev) =>
        prev.dateKey === next.dateKey && prev.weekdayShort === next.weekdayShort
          ? prev
          : next,
      );
    };

    const scheduleNext = () => {
      clearTimeout(timerId);
      const delay = msUntilNextRollover();
      timerId = setTimeout(() => {
        refreshIfChanged();
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      refreshIfChanged();
      scheduleNext();
    };

    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      clearTimeout(timerId);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, []);

  return today.weekdayShort ? today : getKeepsakeDate();
}
