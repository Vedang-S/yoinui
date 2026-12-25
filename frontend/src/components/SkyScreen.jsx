import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCachedFriendStarsForMonth,
  getEntryWithMedia,
  getFriendIdentity,
  getFriendsDisplaySettings,
  getMonthEntries,
  getMonthFavouriteStar,
  getSwipeHintDismissed,
  loadDraft,
  saveSwipeHintDismissed,
  toggleMonthFavouriteStar,
  unsealEntry,
} from '../db/database.js';
import { isEntrySealed } from '../lib/keepsakeDrawer.js';
import { fetchMonthFriendStars } from '../lib/friendsClient.js';
import { createRetryableLazy } from '../lib/lazyWithRetry.js';
import {
  getMondayColumnIndex,
  getMonthCalendarLayout,
  WEEKDAY_HEADERS,
} from '../lib/calendarSky.js';
import {
  canWriteKeepsakeDate,
  compareMonthKeys,
  formatDateKeyParts,
  getMonthMetadata,
  shiftMonthKey,
} from '../lib/keepsakeDate.js';
import { getStarSeed } from '../lib/starField.js';
import { uiSounds } from '../lib/uiSounds.js';
import { useTheme } from '../themes/useTheme.js';
import { MonthConstellationLayer } from './MonthConstellationLayer.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { SheetErrorBoundary, SheetLoadingFallback } from './SheetBoundary.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import './SkyScreen.css';

const StarComposer = createRetryableLazy(() =>
  import('./StarComposer.jsx').then((mod) => ({ default: mod.StarComposer })),
);
const DayMemoryView = createRetryableLazy(() =>
  import('./DayMemoryView.jsx').then((mod) => ({ default: mod.DayMemoryView })),
);
const SettingsSheet = createRetryableLazy(() =>
  import('./SettingsSheet.jsx').then((mod) => ({ default: mod.SettingsSheet })),
);
const FriendsSheet = createRetryableLazy(() =>
  import('./FriendsSheet.jsx').then((mod) => ({ default: mod.FriendsSheet })),
);
const KeepsakeDrawer = createRetryableLazy(() =>
  import('./KeepsakeDrawer.jsx').then((mod) => ({ default: mod.KeepsakeDrawer })),
);

const SHEET_LOADERS = {
  composer: StarComposer,
  memory: DayMemoryView,
  settings: SettingsSheet,
  friends: FriendsSheet,
  drawer: KeepsakeDrawer,
};

function KeepsakeIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </svg>
  );
}

function FriendsIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function MonthSheet({
  sheetData,
  interactive,
  today,
  todaySeed,
  friendStarsByDay,
  combinedError,
  isLoading,
  showLoadingHint,
  entriesLoading,
  initialLoadStitching,
  justStitched,
  unstitchingToday,
  onRetry,
  onLoadMemory,
  onOpenComposerForToday,
}) {
  const calendarRef = useRef(null);
  const entryMap = new Map(sheetData.entries.map((entry) => [entry.day, entry]));
  const entryOrderByDay = new Map(
    sheetData.entries.map((entry, idx) => [entry.day, idx]),
  );

  return (
    <>
      <header className="sky-screen__header">
        {interactive ? (
          <h1 className="sky-screen__month">{sheetData.displayMonth}</h1>
        ) : (
          <p className="sky-screen__month">{sheetData.displayMonth}</p>
        )}
        <RoughStroke
          className="sky-screen__underline"
          variant="underline"
          seed={sheetData.monthSeed}
          width={186}
          height={14}
        />
        {sheetData.isCurrentMonth ? (
          <p className="sky-screen__date">{sheetData.todayDisplayDate}</p>
        ) : null}
      </header>

      {interactive && combinedError ? (
        <div className="sky-screen__notice-wrap" role="alert">
          <RoughPatch
            seed={sheetData.monthSeed + 5}
            tone="muted"
            className="sky-screen__notice-patch"
          >
            <div className="sky-screen__notice">
              <p className="sky-screen__notice-text">
                Saved sky data couldn&apos;t be loaded right now. Showing default cloth.
              </p>
              <button
                type="button"
                className="sky-screen__hand-link"
                onClick={onRetry}
              >
                <span>Try again</span>
                <RoughStroke
                  variant="small-underline"
                  seed={sheetData.monthSeed + 9}
                  width={68}
                  height={8}
                />
              </button>
            </div>
          </RoughPatch>
        </div>
      ) : null}

      {interactive && isLoading && showLoadingHint ? (
        <p className="sky-screen__loading" role="status">
          Opening tonight&apos;s cloth…
        </p>
      ) : null}

      <main
        className="sky-screen__canvas"
        aria-label={interactive ? `${sheetData.displayMonth} sky` : undefined}
      >
        <div className="sky-screen__weekdays" aria-hidden="true">
          {WEEKDAY_HEADERS.map((item, idx) => (
            <div
              key={item.id}
              className={
                idx === sheetData.todayColIndex
                  ? 'sky-screen__weekday sky-screen__weekday--today'
                  : 'sky-screen__weekday'
              }
              style={{
                transform: `translateY(${item.offsetY}px) rotate(${item.tiltDeg}deg)`,
              }}
            >
              <span>{item.label}</span>
              {idx === sheetData.todayColIndex ? (
                <RoughStroke
                  className="sky-screen__weekday-underline"
                  variant="small-underline"
                  seed={sheetData.monthSeed + 3 + idx}
                  width={28}
                  height={6}
                />
              ) : null}
            </div>
          ))}
        </div>

        <div ref={calendarRef} className="sky-screen__calendar">
          <MonthConstellationLayer
            calendarRef={calendarRef}
            calendar={sheetData.calendar}
            entries={sheetData.entries}
            monthKey={sheetData.monthKey}
            highlightDay={
              interactive && sheetData.isCurrentMonth && justStitched ? today.day : null
            }
            animateNewDay={interactive && sheetData.isCurrentMonth && justStitched}
          />

          {sheetData.calendar.cells.map((cell) => {
            if (cell.kind === 'blank') {
              return (
                <div key={cell.key} className="sky-screen__cal-cell" aria-hidden="true" />
              );
            }

            const entry = entryMap.get(cell.day);
            const dayFriendStars = friendStarsByDay?.get(cell.day) ?? [];
            const isTodayUnstitching =
              interactive &&
              sheetData.isCurrentMonth &&
              cell.day === today.day &&
              !entry &&
              Boolean(unstitchingToday);
            const isTodayUnsaved =
              sheetData.isCurrentMonth &&
              cell.day === today.day &&
              !sheetData.todayEntry &&
              !isTodayUnstitching;

            if (!entry && !isTodayUnsaved && !isTodayUnstitching && dayFriendStars.length === 0) {
              return (
                <div key={cell.key} className="sky-screen__cal-cell" aria-hidden="true" />
              );
            }

            const isTodayStar = cell.dateKey === today.dateKey;
            const parts = formatDateKeyParts(cell.dateKey);
            const entryOrder = entryOrderByDay.get(cell.day) ?? 0;
            const shouldAnimateInitial =
              interactive && initialLoadStitching && !(isTodayStar && justStitched);
            const entrySealed = entry ? isEntrySealed(entry, today.dateKey) : false;
            const companionForSaved =
              dayFriendStars.length > 0
                ? {
                    seed:
                      dayFriendStars[0].seed ||
                      getStarSeed(dayFriendStars[0].deviceId),
                    threadId: dayFriendStars[0].threadId,
                    count: dayFriendStars.length,
                  }
                : null;
            const soloFriend = dayFriendStars[0] ?? null;
            const soloExtraCompanion =
              dayFriendStars.length > 1
                ? {
                    seed:
                      dayFriendStars[1].seed ||
                      getStarSeed(dayFriendStars[1].deviceId),
                    threadId: dayFriendStars[1].threadId,
                    count: dayFriendStars.length - 1,
                  }
                : null;

            return (
              <div key={cell.key} className="sky-screen__cal-cell">
                <div
                  className="sky-screen__cal-offset"
                  data-saved-day={entry ? cell.day : undefined}
                  style={{
                    transform: `translate(${cell.offsetX}px, ${cell.offsetY}px)`,
                  }}
                >
                  {isTodayUnstitching ? (
                    <StitchedStar
                      seed={unstitchingToday.seed}
                      variant="saved"
                      threadId={unstitchingToday.threadId}
                      size={50}
                      dayLabel={String(cell.day)}
                      labelAnchor={cell.labelAnchor}
                      animateUnstitch
                      interactive={false}
                    />
                  ) : entry ? (
                    <StitchedStar
                      seed={entry.seed}
                      variant={entry.favourite ? 'favourite' : 'saved'}
                      threadId={entry.threadId}
                      friendCompanion={companionForSaved}
                      sealed={entrySealed}
                      size={isTodayStar ? 50 : cell.starSize}
                      dayLabel={String(cell.day)}
                      labelAnchor={cell.labelAnchor}
                      animateStitch={
                        interactive &&
                        (shouldAnimateInitial || (isTodayStar && justStitched))
                      }
                      stitchDelayMs={
                        shouldAnimateInitial ? Math.min(entryOrder * 100, 1200) : 0
                      }
                      interactive={interactive}
                      label={
                        dayFriendStars.length > 0
                          ? `${parts.displayDate}. Open stitched memory and ${dayFriendStars.length} shared ${dayFriendStars.length === 1 ? 'star' : 'stars'} from friends.`
                          : entrySealed
                            ? `${parts.displayDate}. Sealed star.`
                            : `${parts.displayDate}. Open stitched memory.`
                      }
                      onPress={
                        interactive ? () => onLoadMemory(entry.dateKey) : undefined
                      }
                    />
                  ) : isTodayUnsaved ? (
                    <StitchedStar
                      seed={todaySeed}
                      variant="today-empty"
                      friendCompanion={companionForSaved}
                      size={50}
                      dayLabel={String(cell.day)}
                      labelAnchor={cell.labelAnchor}
                      interactive={interactive}
                      label={
                        dayFriendStars.length > 0
                          ? `Today's star, ${today.displayDate}, not yet stitched. ${dayFriendStars.length} shared ${dayFriendStars.length === 1 ? 'star' : 'stars'} from friends.`
                          : `Today's star, ${today.displayDate}, not yet stitched. What's today's star?`
                      }
                      onPress={interactive ? onOpenComposerForToday : undefined}
                    />
                  ) : (
                    <StitchedStar
                      seed={
                        soloFriend.seed || getStarSeed(soloFriend.deviceId)
                      }
                      variant="saved"
                      threadId={soloFriend.threadId}
                      friendCompanion={soloExtraCompanion}
                      friendSolo
                      size={38}
                      dayLabel={String(cell.day)}
                      labelAnchor={cell.labelAnchor}
                      interactive={interactive}
                      label={`${parts.displayDate}. Read ${dayFriendStars.length} shared ${dayFriendStars.length === 1 ? 'star' : 'stars'} from friends.`}
                      onPress={
                        interactive ? () => onLoadMemory(cell.dateKey) : undefined
                      }
                    />
                  )}
                </div>
              </div>
            );
          })}

          {!sheetData.isCurrentMonth &&
          (!interactive || !entriesLoading) &&
          sheetData.entries.length === 0 ? (
            <p className="sky-screen__empty-past">Open sky.</p>
          ) : null}
        </div>
      </main>
    </>
  );
}

export function SkyScreen({
  today,
  viewedMonthKey,
  onSelectMonth,
  onReturnToToday,
  onReplayWalkthrough,
}) {
  const {
    theme,
    isLoading: themeLoading,
    storageError: themeError,
    retryLoad: retryTheme,
  } = useTheme();

  const [monthEntries, setMonthEntries] = useState([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [entriesError, setEntriesError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [activeSheet, setActiveSheet] = useState(null);
  const [sheetRetryNonce, setSheetRetryNonce] = useState(0);
  const [settingsInitialTab, setSettingsInitialTab] = useState('themes');
  const [selectedDateKey, setSelectedDateKey] = useState(null);
  const [selectedMemory, setSelectedMemory] = useState(null);
  const [selectedMonthFavourite, setSelectedMonthFavourite] = useState(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState(null);

  const [justStitched, setJustStitched] = useState(false);
  const [initialLoadStitching, setInitialLoadStitching] = useState(false);
  const [unstitchingToday, setUnstitchingToday] = useState(null);
  const [showLoadingHint, setShowLoadingHint] = useState(false);
  const [showSwipeHint, setShowSwipeHint] = useState(false);
  const [showFriendsOnCalendar, setShowFriendsOnCalendar] = useState(true);
  const [friendIdentity, setFriendIdentity] = useState(null);
  const [monthFriendStars, setMonthFriendStars] = useState([]);
  const [friendsReloadNonce, setFriendsReloadNonce] = useState(0);
  const [hasDevSamples, setHasDevSamples] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [pageTransition, setPageTransition] = useState(null);

  const stitchTimerRef = useRef(null);
  const initialStitchTimerRef = useRef(null);
  const unstitchTimerRef = useRef(null);
  const pageTurnTimerRef = useRef(null);
  const pageTurnSeqRef = useRef(0);
  const hasPlayedInitialLoadStitchRef = useRef(false);
  const prefetchedMonthRef = useRef(null);
  const isNavigatingRef = useRef(false);
  const memoryRequestRef = useRef(0);
  const touchStartRef = useRef(null);

  const isCurrentMonth = viewedMonthKey === today.monthKey;
  const monthMeta = useMemo(
    () => getMonthMetadata(viewedMonthKey),
    [viewedMonthKey],
  );
  const prevMonthKey = useMemo(
    () => shiftMonthKey(viewedMonthKey, -1),
    [viewedMonthKey],
  );
  const nextMonthKey = useMemo(
    () => shiftMonthKey(viewedMonthKey, 1),
    [viewedMonthKey],
  );
  const prevMonthMeta = useMemo(
    () => getMonthMetadata(prevMonthKey),
    [prevMonthKey],
  );
  const nextMonthMeta = useMemo(
    () => getMonthMetadata(nextMonthKey),
    [nextMonthKey],
  );

  const isLoading = themeLoading || entriesLoading;
  const combinedError = themeError || entriesError;

  const retryAll = useCallback(() => {
    if (themeError) retryTheme();
    prefetchedMonthRef.current = null;
    setReloadNonce((n) => n + 1);
  }, [retryTheme, themeError]);

  useEffect(() => {
    let cancelled = false;

    async function loadMonth() {
      const prefetched = prefetchedMonthRef.current;
      if (prefetched && prefetched.monthKey === viewedMonthKey) {
        prefetchedMonthRef.current = null;
        setMonthEntries(prefetched.entries);
        setEntriesLoading(false);
        setEntriesError(null);

        if (isCurrentMonth) {
          try {
            const draftResult = await loadDraft(today.dateKey);
            if (!cancelled) {
              setHasDraft(
                Boolean(
                  draftResult &&
                    (draftResult.text?.trim() || draftResult.attachments?.length > 0),
                ),
              );
            }
          } catch {
            // Keep prior draft state cleanly
          }
        }
        return;
      }

      setEntriesLoading(true);
      setEntriesError(null);

      try {
        const [entriesResult, draftResult] = await Promise.all([
          getMonthEntries(viewedMonthKey),
          isCurrentMonth ? loadDraft(today.dateKey) : Promise.resolve(null),
        ]);

        let devSamples = false;
        if (import.meta.env.DEV) {
          const { hasDevSampleEntries } = await import('../db/devSeed.js');
          devSamples = await hasDevSampleEntries();
        }

        if (cancelled) return;

        setMonthEntries(entriesResult);
        setHasDraft(
          Boolean(
            draftResult &&
              (draftResult.text?.trim() || draftResult.attachments?.length > 0),
          ),
        );
        setHasDevSamples(devSamples);

        if (!hasPlayedInitialLoadStitchRef.current) {
          hasPlayedInitialLoadStitchRef.current = true;
          const reducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

          if (!reducedMotion && entriesResult.length > 0) {
            setInitialLoadStitching(true);
            clearTimeout(initialStitchTimerRef.current);
            const totalDuration = Math.min(2600, 950 + entriesResult.length * 100);
            initialStitchTimerRef.current = setTimeout(() => {
              setInitialLoadStitching(false);
            }, totalDuration);
          }
        }
      } catch (err) {
        if (cancelled) return;
        setEntriesError(
          err instanceof Error ? err.message : 'Unable to read saved stars right now.',
        );
      } finally {
        if (!cancelled) {
          setEntriesLoading(false);
        }
      }
    }

    loadMonth();

    return () => {
      cancelled = true;
    };
  }, [isCurrentMonth, reloadNonce, today.dateKey, viewedMonthKey]);

  useEffect(() => {
    if (!isLoading) return undefined;
    const timer = setTimeout(() => {
      setShowLoadingHint(true);
    }, 150);
    return () => {
      clearTimeout(timer);
      setShowLoadingHint(false);
    };
  }, [isLoading]);

  useEffect(() => {
    return () => {
      clearTimeout(stitchTimerRef.current);
      clearTimeout(initialStitchTimerRef.current);
      clearTimeout(unstitchTimerRef.current);
      clearTimeout(pageTurnTimerRef.current);
    };
  }, []);

  const calendar = useMemo(
    () => getMonthCalendarLayout(viewedMonthKey),
    [viewedMonthKey],
  );

  const todayEntry = useMemo(
    () =>
      isCurrentMonth
        ? monthEntries.find((entry) => entry.dateKey === today.dateKey) ?? null
        : null,
    [isCurrentMonth, monthEntries, today.dateKey],
  );

  const todayColIndex = useMemo(
    () =>
      isCurrentMonth
        ? getMondayColumnIndex(new Date(today.year, today.month - 1, today.day).getDay())
        : -1,
    [isCurrentMonth, today.day, today.month, today.year],
  );

  const todaySeed = todayEntry?.seed ?? getStarSeed(today.dateKey);
  const monthSeed = getStarSeed(viewedMonthKey);

  useEffect(() => {
    let cancelled = false;
    getSwipeHintDismissed()
      .then((dismissed) => {
        if (!cancelled && !dismissed) {
          setShowSwipeHint(true);
        }
      })
      .catch(() => {});
    getFriendsDisplaySettings()
      .then((prefs) => {
        if (!cancelled) {
          setShowFriendsOnCalendar(prefs.showOnCalendar);
        }
      })
      .catch(() => {});
    getFriendIdentity()
      .then((id) => {
        if (!cancelled) {
          setFriendIdentity(id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadFriendStars() {
      if (!showFriendsOnCalendar) {
        if (!cancelled) setMonthFriendStars([]);
        return;
      }
      try {
        const cached = await getCachedFriendStarsForMonth(viewedMonthKey);
        if (!cancelled) {
          setMonthFriendStars(cached);
        }
      } catch {
        // Keep prior friend stars cleanly
      }
      if (!friendIdentity?.registered) return;
      try {
        const result = await fetchMonthFriendStars(viewedMonthKey);
        if (!cancelled) {
          setMonthFriendStars(result.stars);
        }
      } catch {
        // Stay quiet when offline or unconfigured
      }
    }

    loadFriendStars();
    return () => {
      cancelled = true;
    };
  }, [friendIdentity?.registered, friendsReloadNonce, showFriendsOnCalendar, viewedMonthKey]);

  const friendStarsByDay = useMemo(() => {
    const map = new Map();
    if (!showFriendsOnCalendar) return map;
    for (const star of monthFriendStars) {
      if (!star || typeof star.day !== 'number') continue;
      if (!map.has(star.day)) map.set(star.day, []);
      map.get(star.day).push(star);
    }
    return map;
  }, [monthFriendStars, showFriendsOnCalendar]);

  const selectedDateFriendStars = useMemo(() => {
    if (!selectedDateKey) return [];
    return monthFriendStars.filter((star) => star.dateKey === selectedDateKey);
  }, [monthFriendStars, selectedDateKey]);

  const dismissSwipeHint = useCallback(() => {
    uiSounds.playTap();
    setShowSwipeHint(false);
    saveSwipeHintDismissed().catch(() => {});
  }, []);

  const navigateMonth = useCallback(
    async (targetMonthKey, useReturnToday = false) => {
      if (targetMonthKey === viewedMonthKey || isNavigatingRef.current) return;
      uiSounds.playPageTurn();
      setShowSwipeHint(false);
      saveSwipeHintDismissed().catch(() => {});
      isNavigatingRef.current = true;

      try {
        const direction =
          compareMonthKeys(targetMonthKey, viewedMonthKey) < 0 ? 'prev' : 'next';

        // Pre-fetch next month entries before starting slide so frame 0 is complete
        let nextEntries = [];
        try {
          nextEntries = await getMonthEntries(targetMonthKey);
          prefetchedMonthRef.current = {
            monthKey: targetMonthKey,
            entries: nextEntries,
          };
        } catch {
          prefetchedMonthRef.current = null;
        }

        const reducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

        if (!reducedMotion) {
          pageTurnSeqRef.current += 1;
          const seqId = pageTurnSeqRef.current;

          setPageTransition({
            id: seqId,
            direction,
            outgoing: {
              monthKey: viewedMonthKey,
              displayMonth: monthMeta.displayMonth,
              isCurrentMonth,
              todayDisplayDate: today.displayDate,
              monthSeed,
              calendar,
              entries: monthEntries,
              todayColIndex,
              todayEntry,
            },
          });

          clearTimeout(pageTurnTimerRef.current);
          pageTurnTimerRef.current = setTimeout(() => {
            setPageTransition((current) => (current?.id === seqId ? null : current));
          }, 440);
        }

        if (prefetchedMonthRef.current?.monthKey === targetMonthKey) {
          setMonthEntries(nextEntries);
          setEntriesLoading(false);
          setEntriesError(null);
        }

        setInitialLoadStitching(false);
        clearTimeout(initialStitchTimerRef.current);

        if (useReturnToday) {
          onReturnToToday();
        } else {
          onSelectMonth(targetMonthKey);
        }
      } finally {
        isNavigatingRef.current = false;
      }
    },
    [
      calendar,
      isCurrentMonth,
      monthEntries,
      monthMeta.displayMonth,
      monthSeed,
      onReturnToToday,
      onSelectMonth,
      today.displayDate,
      todayColIndex,
      todayEntry,
      viewedMonthKey,
    ],
  );

  const loadMemoryForDate = useCallback(async (dateKey) => {
    uiSounds.playTap();
    const requestId = memoryRequestRef.current + 1;
    memoryRequestRef.current = requestId;

    setSelectedDateKey(dateKey);
    setSelectedMemory(null);
    setSelectedMonthFavourite(null);
    setMemoryLoading(true);
    setMemoryError(null);
    setActiveSheet('memory');

    try {
      const result = await getEntryWithMedia(dateKey);
      if (memoryRequestRef.current !== requestId) return;
      setSelectedMemory(result);
      if (result?.entry?.monthKey) {
        const monthFav = await getMonthFavouriteStar(result.entry.monthKey);
        if (memoryRequestRef.current !== requestId) return;
        setSelectedMonthFavourite(monthFav);
      }
    } catch (err) {
      if (memoryRequestRef.current !== requestId) return;
      setMemoryError(
        err instanceof Error ? err.message : 'Unable to open this star right now.',
      );
    } finally {
      if (memoryRequestRef.current === requestId) {
        setMemoryLoading(false);
      }
    }
  }, []);

  const handleOpenComposerForToday = () => {
    if (unstitchingToday) return;
    if (todayEntry) {
      loadMemoryForDate(today.dateKey).then(() => {});
      return;
    }
    uiSounds.playStitchOpen();
    setSelectedDateKey(today.dateKey);
    setSelectedMemory(null);
    setActiveSheet('composer');
  };

  const handleStarSaved = (saved) => {
    const prevThreadId = todayEntry?.threadId ?? null;
    const threadChanged = (saved.entry.threadId ?? null) !== prevThreadId;

    setUnstitchingToday(null);
    clearTimeout(unstitchTimerRef.current);

    setMonthEntries((prev) => {
      const filtered = prev.filter((item) => item.dateKey !== saved.entry.dateKey);
      return [...filtered, saved.entry].sort((a, b) => a.day - b.day);
    });
    setSelectedMemory({ entry: saved.entry, media: saved.media });
    setHasDraft(false);
    setActiveSheet(null);

    if (saved.isNew || threadChanged) {
      setJustStitched(true);
      clearTimeout(stitchTimerRef.current);
      stitchTimerRef.current = setTimeout(() => {
        setJustStitched(false);
      }, 1250);
    }
  };

  const handleStarCleared = () => {
    const clearedSeed = todayEntry?.seed ?? todaySeed;
    const clearedThreadId = todayEntry?.threadId ?? null;

    setMonthEntries((prev) => prev.filter((item) => item.dateKey !== today.dateKey));
    setSelectedMemory(null);
    setHasDraft(false);
    setJustStitched(false);
    setActiveSheet(null);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (!reducedMotion) {
      setUnstitchingToday({ seed: clearedSeed, threadId: clearedThreadId });
      clearTimeout(unstitchTimerRef.current);
      unstitchTimerRef.current = setTimeout(() => {
        setUnstitchingToday(null);
      }, 940);
    }
  };

  const handleToggleFavourite = useCallback(async (entry) => {
    if (!entry?.dateKey || !entry?.monthKey) return null;
    try {
      const { favourite } = await toggleMonthFavouriteStar(
        entry.monthKey,
        entry.dateKey,
      );
      setSelectedMemory((prev) =>
        prev?.entry?.dateKey === entry.dateKey
          ? { ...prev, entry: { ...prev.entry, favourite } }
          : prev,
      );
      setSelectedMonthFavourite(
        favourite ? { ...entry, favourite: true } : null,
      );
      setMonthEntries((prev) =>
        prev.map((row) => {
          if (row.dateKey === entry.dateKey) {
            return { ...row, favourite };
          }
          if (favourite && row.monthKey === entry.monthKey && row.favourite) {
            return { ...row, favourite: false };
          }
          return row;
        }),
      );
      return { favourite };
    } catch {
      // Leave current state intact if IndexedDB update fails
      return null;
    }
  }, []);

  const handleUnsealEntry = useCallback(async (entry) => {
    if (!entry?.dateKey) return;
    try {
      await unsealEntry(entry.dateKey);
      setSelectedMemory((prev) =>
        prev?.entry?.dateKey === entry.dateKey
          ? { ...prev, entry: { ...prev.entry, sealedUntil: null } }
          : prev,
      );
      setMonthEntries((prev) =>
        prev.map((row) =>
          row.dateKey === entry.dateKey ? { ...row, sealedUntil: null } : row,
        ),
      );
    } catch {
      // Leave current state intact if IndexedDB update fails
    }
  }, []);

  const handleCloseComposer = () => {
    setActiveSheet(null);
    loadDraft(today.dateKey)
      .then((draft) => {
        setHasDraft(
          Boolean(draft && (draft.text?.trim() || draft.attachments?.length > 0)),
        );
      })
      .catch(() => {});
  };

  const handleTouchStart = (event) => {
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;

    if (dx > 0) {
      navigateMonth(prevMonthKey);
    } else if (!isCurrentMonth) {
      navigateMonth(nextMonthKey);
    }
  };

  const handleBackupRestored = useCallback(() => {
    retryTheme();
    getFriendsDisplaySettings()
      .then((prefs) => setShowFriendsOnCalendar(prefs.showOnCalendar))
      .catch(() => {});
    getFriendIdentity()
      .then((id) => setFriendIdentity(id))
      .catch(() => {});
    setFriendsReloadNonce((n) => n + 1);
    prefetchedMonthRef.current = null;
    setReloadNonce((n) => n + 1);
  }, [retryTheme]);

  const handleToggleDevSeed = async () => {
    if (!import.meta.env.DEV || devBusy) return;
    setDevBusy(true);
    try {
      const { clearTestSky, seedTestSky } = await import('../db/devSeed.js');
      if (hasDevSamples) {
        await clearTestSky();
      } else {
        await seedTestSky(today, theme.id);
      }
      retryTheme();
      setFriendsReloadNonce((n) => n + 1);
      prefetchedMonthRef.current = null;
      setReloadNonce((n) => n + 1);
    } finally {
      setDevBusy(false);
    }
  };

  const currentSheetData = {
    monthKey: viewedMonthKey,
    displayMonth: monthMeta.displayMonth,
    isCurrentMonth,
    todayDisplayDate: today.displayDate,
    monthSeed,
    calendar,
    entries: monthEntries,
    todayColIndex,
    todayEntry,
  };

  const enterClass =
    pageTransition?.direction === 'prev'
      ? 'sky-screen__page sky-screen__page--current sky-screen__page--enter-left'
      : pageTransition?.direction === 'next'
        ? 'sky-screen__page sky-screen__page--current sky-screen__page--enter-right'
        : 'sky-screen__page sky-screen__page--current';

  const exitClass =
    pageTransition?.direction === 'prev'
      ? 'sky-screen__page sky-screen__page--outgoing sky-screen__page--exit-right'
      : 'sky-screen__page sky-screen__page--outgoing sky-screen__page--exit-left';

  return (
    <div
      className="sky-screen"
      data-friends-sky={showFriendsOnCalendar ? 'shown' : 'hidden'}
    >
      <div className="sky-screen__frame">
        <div className="sky-screen__top-actions">
          <button
            type="button"
            className="sky-screen__nav-btn"
            aria-label="Your keepsake"
            title="Your keepsake"
            onClick={() => {
              uiSounds.playTap();
              setActiveSheet('drawer');
            }}
          >
            <KeepsakeIcon />
          </button>
          <button
            type="button"
            className="sky-screen__nav-btn"
            aria-label="Friends"
            title="Friends"
            onClick={() => {
              uiSounds.playTap();
              setActiveSheet('friends');
            }}
          >
            <FriendsIcon />
          </button>
          <button
            type="button"
            className="sky-screen__nav-btn"
            aria-label="Settings"
            title="Settings"
            onPointerEnter={() => {
              SettingsSheet.preload();
            }}
            onFocus={() => {
              SettingsSheet.preload();
            }}
            onClick={() => {
              uiSounds.playTap();
              setSettingsInitialTab('themes');
              setActiveSheet('settings');
            }}
          >
            <SettingsIcon />
          </button>
        </div>

        <nav className="sky-screen__edge-nav" aria-label="Month navigation">
          <div className="sky-screen__edge-zone sky-screen__edge-zone--prev">
            <button
              type="button"
              className="sky-screen__edge-btn"
              aria-label={`Previous month: ${prevMonthMeta.displayMonth}`}
              title={prevMonthMeta.displayMonth}
              onClick={() => navigateMonth(prevMonthKey)}
            >
              <ChevronLeftIcon />
            </button>
          </div>

          {!isCurrentMonth ? (
            <div className="sky-screen__edge-zone sky-screen__edge-zone--next">
              <button
                type="button"
                className="sky-screen__edge-btn"
                aria-label={`Next month: ${nextMonthMeta.displayMonth}`}
                title={nextMonthMeta.displayMonth}
                onClick={() => navigateMonth(nextMonthKey)}
              >
                <ChevronRightIcon />
              </button>
            </div>
          ) : null}
        </nav>

        <div
          className="sky-screen__stage"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {pageTransition ? (
            <div
              key={`out-${pageTransition.id}`}
              className={exitClass}
              aria-hidden="true"
            >
              <MonthSheet
                sheetData={pageTransition.outgoing}
                interactive={false}
                today={today}
                todaySeed={todaySeed}
                friendStarsByDay={null}
                combinedError={null}
                isLoading={false}
                showLoadingHint={false}
                entriesLoading={false}
                initialLoadStitching={false}
                justStitched={false}
                unstitchingToday={null}
                onRetry={retryAll}
                onLoadMemory={loadMemoryForDate}
                onOpenComposerForToday={handleOpenComposerForToday}
              />
            </div>
          ) : null}

          <div key={viewedMonthKey} className={enterClass}>
            <MonthSheet
              sheetData={currentSheetData}
              interactive
              today={today}
              todaySeed={todaySeed}
              friendStarsByDay={friendStarsByDay}
              combinedError={combinedError}
              isLoading={isLoading}
              showLoadingHint={showLoadingHint}
              entriesLoading={entriesLoading}
              initialLoadStitching={initialLoadStitching}
              justStitched={justStitched}
              unstitchingToday={unstitchingToday}
              onRetry={retryAll}
              onLoadMemory={loadMemoryForDate}
              onOpenComposerForToday={handleOpenComposerForToday}
            />
          </div>
        </div>

        {showSwipeHint ? (
          <aside className="sky-screen__hint" aria-label="Navigation tip">
            <p className="sky-screen__hint-text">
              <span className="sky-screen__hint-touch">
                Swipe across the sky to drift between months.
              </span>
              <span className="sky-screen__hint-pointer">
                Hover the sky edges or swipe to drift between months.
              </span>
            </p>
            <button
              type="button"
              className="sky-screen__hint-dismiss"
              onClick={dismissSwipeHint}
            >
              <span>Got it</span>
              <RoughStroke
                variant="small-underline"
                seed={monthSeed + 37}
                width={44}
                height={6}
              />
            </button>
          </aside>
        ) : null}

        {isCurrentMonth && !todayEntry && !unstitchingToday ? (
          <footer className="sky-screen__footer">
            <p className="sky-screen__prompt" id="today-prompt">
              What&apos;s today&apos;s star?
            </p>
            {hasDraft ? (
              <p className="sky-screen__draft-cue">Draft kept on this device</p>
            ) : null}

            <div className="sky-screen__action-wrap">
              <RoughPatch seed={todaySeed + 7} tone="gold">
                <button
                  type="button"
                  className="sky-screen__stitch-btn"
                  aria-describedby="today-prompt"
                  onClick={() => {
                    uiSounds.playStitchOpen();
                    setSelectedDateKey(today.dateKey);
                    setSelectedMemory(null);
                    setActiveSheet('composer');
                  }}
                >
                  Stitch it
                </button>
              </RoughPatch>
            </div>
          </footer>
        ) : !isCurrentMonth ? (
          <footer className="sky-screen__footer sky-screen__footer--past">
            <button
              type="button"
              className="sky-screen__hand-link"
              onClick={() => navigateMonth(today.monthKey, true)}
            >
              <span>Back to today</span>
              <RoughStroke
                variant="small-underline"
                seed={monthSeed + 21}
                width={92}
                height={8}
              />
            </button>
          </footer>
        ) : null}

        {import.meta.env.DEV ? (
          <div className="sky-screen__dev-bar">
            <button
              type="button"
              className="sky-screen__dev-btn"
              disabled={devBusy}
              onClick={handleToggleDevSeed}
            >
              {devBusy
                ? 'Updating test sky…'
                : hasDevSamples
                  ? 'Clear test sky'
                  : 'Seed test sky'}
            </button>
          </div>
        ) : null}
      </div>

      <SheetErrorBoundary
        resetKey={`${activeSheet ?? 'none'}-${sheetRetryNonce}`}
        onClose={() => setActiveSheet(null)}
        onRetry={() => {
          const loader = activeSheet ? SHEET_LOADERS[activeSheet] : null;
          loader?.reset?.();
          setSheetRetryNonce((n) => n + 1);
        }}
      >
      <Suspense
        fallback={
          <SheetLoadingFallback onClose={() => setActiveSheet(null)} />
        }
      >
        {activeSheet === 'composer' ? (
          <StarComposer
            today={today}
            initialEntry={selectedMemory?.entry ?? todayEntry}
            initialMedia={selectedMemory?.media ?? []}
            canShareWithFriends={Boolean(friendIdentity?.registered)}
            onSaved={handleStarSaved}
            onCleared={handleStarCleared}
            onClose={handleCloseComposer}
          />
        ) : null}

        {activeSheet === 'memory' && selectedDateKey ? (
          <DayMemoryView
            key={selectedDateKey}
            dateKey={selectedDateKey}
            entry={selectedMemory?.entry ?? null}
            media={selectedMemory?.media ?? []}
            monthFavourite={selectedMonthFavourite}
            friendStars={selectedDateFriendStars}
            todayDateKey={today.dateKey}
            isLoading={memoryLoading}
            error={memoryError}
            canEdit={canWriteKeepsakeDate(selectedDateKey)}
            onEdit={() => setActiveSheet('composer')}
            onToggleFavourite={handleToggleFavourite}
            onUnsealEntry={handleUnsealEntry}
            onRetry={() => loadMemoryForDate(selectedDateKey)}
            onClose={() => setActiveSheet(null)}
          />
        ) : null}

        {activeSheet === 'drawer' ? (
          <KeepsakeDrawer
            today={today}
            todayHasEntry={Boolean(todayEntry)}
            viewedMonthKey={viewedMonthKey}
            onSelectMonth={(monthKey) => {
              navigateMonth(monthKey);
              setActiveSheet(null);
            }}
            onOpenMemory={(dateKey) => loadMemoryForDate(dateKey)}
            onStitchToday={() => {
              if (!isCurrentMonth) {
                onSelectMonth(today.monthKey);
              }
              setSelectedDateKey(today.dateKey);
              setSelectedMemory(null);
              setActiveSheet('composer');
            }}
            onOpenBackup={() => {
              setSettingsInitialTab('backup');
              setActiveSheet('settings');
            }}
            onClose={() => setActiveSheet(null)}
          />
        ) : null}

        {activeSheet === 'friends' ? (
          <FriendsSheet
            showFriendsOnCalendar={showFriendsOnCalendar}
            onFriendsDisplayChange={setShowFriendsOnCalendar}
            onCircleUpdated={(updatedIdentity) => {
              if (updatedIdentity) setFriendIdentity(updatedIdentity);
              setFriendsReloadNonce((n) => n + 1);
            }}
            onClose={() => setActiveSheet(null)}
          />
        ) : null}

        {activeSheet === 'settings' ? (
          <SettingsSheet
            key={settingsInitialTab}
            initialTab={settingsInitialTab}
            viewedDisplayMonth={monthMeta.displayMonth}
            onFriendsDisplayChange={setShowFriendsOnCalendar}
            onOpenFriends={() => setActiveSheet('friends')}
            onReplayWalkthrough={onReplayWalkthrough}
            onRestored={handleBackupRestored}
            onClose={() => setActiveSheet(null)}
          />
        ) : null}
      </Suspense>
      </SheetErrorBoundary>
    </div>
  );
}
