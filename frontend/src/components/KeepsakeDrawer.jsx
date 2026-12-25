import { useEffect, useId, useMemo, useState } from 'react';
import { getKeepsakeDrawerSnapshot } from '../db/database.js';
import {
  buildThreadTapestry,
  buildYearQuilt,
  countKeepsakeCategories,
  filterKeepsakeEntries,
  formatRelativeBackupAge,
  getOnThisDayEchoes,
  getWarmTimeGreeting,
  getYearRevealStars,
  isEntrySealed,
  pickRandomEntry,
} from '../lib/keepsakeDrawer.js';
import { formatDateKeyParts } from '../lib/keepsakeDate.js';
import { uiSounds } from '../lib/uiSounds.js';
import { resolveThreadColor } from '../themes/themeSchema.js';
import { useTheme } from '../themes/useTheme.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import { YearRevealModal } from './YearRevealModal.jsx';
import './KeepsakeDrawer.css';

const DRAWER_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'find', label: 'Find a memory' },
];

function CornerCrossStitch({ className }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 16 16 4" />
      <path d="M5 5 15 15" />
    </svg>
  );
}

function DashedStarIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="3 2.5"
      aria-hidden="true"
    >
      <path d="M14 3.5 16.9 10.1 24 10.7 18.6 15.4 20.2 22.4 14 18.7 7.8 22.4 9.4 15.4 4 10.7 11.1 10.1Z" />
    </svg>
  );
}

function StarJarArt() {
  return (
    <svg
      className="keepsake-drawer__jar-svg"
      width="56"
      height="62"
      viewBox="0 0 56 62"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="19" y="5" width="18" height="6" rx="2" />
      <path d="M17 14h22" strokeWidth="1.8" />
      <path d="M19 11v4c0 2.2-7 4-7 11v22c0 5.5 3.6 9 9 9h14c5.4 0 9-3.5 9-9V26c0-7-7-8.8-7-11v-4" />
      <path
        d="M17 28v16"
        opacity="0.32"
        strokeWidth="1.25"
        strokeDasharray="3 4"
      />
      <path
        className="ks-jar-star ks-jar-star--1"
        d="M23 42l1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.3-2.2 1.3.5-2.5-1.9-1.7 2.5-.3Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        className="ks-jar-star ks-jar-star--2"
        d="M34 38l.9 1.9 2.1.2-1.6 1.4.4 2.1-1.8-1-1.8 1 .4-2.1-1.6-1.4 2.1-.2Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        className="ks-jar-star ks-jar-star--3"
        d="M27 29l.8 1.6 1.8.2-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.2Z"
        fill="currentColor"
        stroke="none"
      />
      <circle
        className="ks-jar-star ks-jar-star--4"
        cx="35"
        cy="47"
        r="1.9"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

function ShelfFavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3.2 2.65 5.42 5.95.86-4.3 4.2 1.02 5.92L12 16.8l-5.32 2.8 1.02-5.92-4.3-4.2 5.95-.86Z" />
    </svg>
  );
}

function ShelfScrapbookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 14.5 19.2 4.8a2.1 2.1 0 0 1 3 3L12.5 17.5" />
      <path d="M9.5 14.5c-2.2-.8-4.5.4-5.2 2.7-.4 1.3-1 2.3-2.3 2.8 1.5.7 3.8.9 5.5.2 2.3-.9 3.1-3.4 2-5.7Z" />
    </svg>
  );
}

function ShelfMediaIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <circle cx="8.5" cy="10" r="1.4" />
      <path d="m3 16 4.5-4.5 3.5 3.5L14.5 12l6.5 6" />
    </svg>
  );
}

function ShelfVoiceIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3M8.5 21h7" />
    </svg>
  );
}

function ShelfSharedIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

const CATEGORY_SHELVES = [
  { id: 'favourite', label: 'Kept close', Icon: ShelfFavIcon },
  { id: 'scrapbook', label: 'Scrapbooks', Icon: ShelfScrapbookIcon },
  { id: 'media', label: 'Photos & clips', Icon: ShelfMediaIcon },
  { id: 'voice', label: 'Voice notes', Icon: ShelfVoiceIcon },
  { id: 'shared', label: 'Shared', Icon: ShelfSharedIcon },
];

function seededPinPosition(seed, idx) {
  const s = Math.sin(seed * 41.7 + idx * 17.3) * 43758.5453;
  const t = Math.sin(seed * 19.1 + idx * 53.9) * 28471.3217;
  const rx = s - Math.floor(s);
  const ry = t - Math.floor(t);
  return {
    left: `${12 + rx * 76}%`,
    top: `${16 + ry * 68}%`,
  };
}

export function KeepsakeDrawer({
  today,
  todayHasEntry,
  viewedMonthKey,
  onSelectMonth,
  onOpenMemory,
  onStitchToday,
  onOpenBackup,
  onClose,
}) {
  const uid = useId();
  const { theme, availableThemes, favouriteThemeId } = useTheme();
  const [snapshot, setSnapshot] = useState({
    entries: [],
    months: [],
    mediaSummaryByDate: {},
    lastBackupAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  const [selectedYear, setSelectedYear] = useState(today.year);
  const [yearDirection, setYearDirection] = useState('next');

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(null);
  const [showAllStars, setShowAllStars] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [revealOpen, setRevealOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getKeepsakeDrawerSnapshot()
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const themeById = useMemo(
    () => new Map(availableThemes.map((item) => [item.id, item])),
    [availableThemes],
  );

  const quilt = useMemo(
    () => buildYearQuilt(snapshot.entries, snapshot.months, today.monthKey),
    [snapshot.entries, snapshot.months, today.monthKey],
  );

  const activeYear = quilt.years.includes(selectedYear)
    ? selectedYear
    : (quilt.years[0] ?? today.year);
  const activeYearIndex = quilt.years.indexOf(activeYear);
  const yearTiles = quilt.byYear[activeYear] ?? [];

  const categoryCounts = useMemo(
    () => countKeepsakeCategories(snapshot.entries, snapshot.mediaSummaryByDate),
    [snapshot.entries, snapshot.mediaSummaryByDate],
  );

  const favouriteEntries = useMemo(
    () =>
      [...snapshot.entries]
        .filter((item) => Boolean(item.favourite) && !isEntrySealed(item, today.dateKey))
        .sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey))),
    [snapshot.entries, today.dateKey],
  );

  const onThisDayEchoes = useMemo(
    () => getOnThisDayEchoes(snapshot.entries, today.dateKey),
    [snapshot.entries, today.dateKey],
  );

  const sealedEntries = useMemo(
    () =>
      snapshot.entries
        .filter((item) => isEntrySealed(item, today.dateKey))
        .sort((a, b) => String(a.sealedUntil).localeCompare(String(b.sealedUntil))),
    [snapshot.entries, today.dateKey],
  );

  const yearReveal = useMemo(
    () => getYearRevealStars(snapshot.entries, activeYear, today.dateKey),
    [activeYear, snapshot.entries, today.dateKey],
  );

  const threadTapestry = useMemo(
    () =>
      buildThreadTapestry(
        snapshot.entries,
        activeYear,
        (threadId) => resolveThreadColor(theme, threadId) ?? theme.colors.thread,
      ),
    [activeYear, snapshot.entries, theme],
  );

  const isBrowsingResults = Boolean(query.trim() || activeFilter || showAllStars);

  const filteredEntries = useMemo(
    () =>
      isBrowsingResults
        ? filterKeepsakeEntries(snapshot.entries, snapshot.mediaSummaryByDate, {
            query,
            filter: activeFilter ?? 'all',
            todayDateKey: today.dateKey,
          })
        : [],
    [activeFilter, isBrowsingResults, query, snapshot.entries, snapshot.mediaSummaryByDate, today.dateKey],
  );

  const uniqueClothCount = useMemo(() => {
    const ids = new Set();
    for (const m of snapshot.months) {
      if (m?.themeId) ids.add(m.themeId);
    }
    if (ids.size === 0 && snapshot.entries.length > 0) return 1;
    return ids.size;
  }, [snapshot.entries.length, snapshot.months]);

  const handleTabKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (index + delta + DRAWER_TABS.length) % DRAWER_TABS.length;
    const nextId = DRAWER_TABS[nextIdx].id;
    uiSounds.playTap();
    setActiveTab(nextId);
    document.getElementById(`${uid}-tab-${nextId}`)?.focus();
  };

  const handleChangeYear = (nextYear) => {
    if (nextYear === activeYear) return;
    uiSounds.playTap();
    setYearDirection(nextYear > activeYear ? 'next' : 'prev');
    setSelectedYear(nextYear);
  };

  const handleRandomJar = () => {
    const picked = pickRandomEntry(snapshot.entries, null, Math.random, today.dateKey);
    if (!picked) return;
    uiSounds.playTap();
    onOpenMemory(picked.dateKey);
  };

  const handleResetBrowse = () => {
    uiSounds.playTap();
    setQuery('');
    setActiveFilter(null);
    setShowAllStars(false);
    setVisibleLimit(24);
  };

  const resolveTileTheme = (themeId) =>
    themeById.get(themeId) ??
    themeById.get(favouriteThemeId) ??
    theme;

  const greeting = getWarmTimeGreeting();
  const summarySentence = loading
    ? 'Gathering your stitched sky…'
    : snapshot.entries.length === 0
      ? `${greeting} · Your cloth sky is just beginning.`
      : `${greeting} · ${snapshot.entries.length} ${snapshot.entries.length === 1 ? 'star' : 'stars'} across ${uniqueClothCount} ${uniqueClothCount === 1 ? 'cloth' : 'cloths'}`;

  return (
    <UnrollSheet ariaLabel="Your keepsake" onClose={onClose}>
      <div className="keepsake-drawer">
        <div className="keepsake-drawer__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={61} />
        </div>

        <header className="keepsake-drawer__header">
          <span className="keepsake-drawer__speck keepsake-drawer__speck--1" aria-hidden="true" />
          <span className="keepsake-drawer__speck keepsake-drawer__speck--2" aria-hidden="true" />
          <span className="keepsake-drawer__speck keepsake-drawer__speck--3" aria-hidden="true" />
          <h2 className="keepsake-drawer__title">Your keepsake</h2>
          <RoughStroke variant="underline" seed={79} width={174} height={13} />
          <p className="keepsake-drawer__subtitle">{summarySentence}</p>
        </header>

        <div className="keepsake-drawer__tabs" role="tablist" aria-label="Keepsake sections">
          {DRAWER_TABS.map((tab, index) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${uid}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${uid}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                className={
                  selected
                    ? 'keepsake-drawer__tab keepsake-drawer__tab--active'
                    : 'keepsake-drawer__tab'
                }
                onClick={() => {
                  uiSounds.playTap();
                  setActiveTab(tab.id);
                }}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span>{tab.label}</span>
                {selected ? (
                  <RoughStroke
                    variant="small-underline"
                    seed={131 + index * 11}
                    width={tab.id === 'find' ? 92 : 64}
                    height={7}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {activeTab === 'overview' ? (
          <section
            id={`${uid}-panel-overview`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-overview`}
            className="keepsake-drawer__panel"
          >
            {!todayHasEntry ? (
              <div className="keepsake-drawer__today-card">
                <div className="keepsake-drawer__today-copy">
                  <span className="keepsake-drawer__today-icon">
                    <DashedStarIcon />
                  </span>
                  <div>
                    <p className="keepsake-drawer__today-title">
                      Tonight&apos;s sky is still open
                    </p>
                    <p className="keepsake-drawer__today-note">
                      One small good thing from today.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="keepsake-drawer__today-btn"
                  onClick={() => {
                    uiSounds.playStitchOpen();
                    onStitchToday();
                  }}
                >
                  Stitch today&apos;s star
                </button>
              </div>
            ) : null}

            {snapshot.entries.length > 0 ? (
              <button
                type="button"
                className="keepsake-drawer__jar-card"
                onClick={handleRandomJar}
              >
                <CornerCrossStitch className="keepsake-drawer__jar-tack keepsake-drawer__jar-tack--tl" />
                <CornerCrossStitch className="keepsake-drawer__jar-tack keepsake-drawer__jar-tack--br" />
                <span className="keepsake-drawer__jar-art-wrap">
                  <StarJarArt />
                </span>
                <span className="keepsake-drawer__jar-copy">
                  <span className="keepsake-drawer__jar-title">
                    Reach into the jar
                  </span>
                  <span className="keepsake-drawer__jar-note">
                    Pull out a surprise good day from your sky
                  </span>
                  <span className="keepsake-drawer__jar-cue" aria-hidden="true">
                    Pick one →
                  </span>
                </span>
              </button>
            ) : null}

            {onThisDayEchoes.length > 0 ? (
              <section className="keepsake-drawer__section" aria-label="On this day">
                <h3 className="keepsake-drawer__subheading">On this day</h3>
                <div className="keepsake-drawer__echo-list">
                  {onThisDayEchoes.map((echo) => {
                    const parts = formatDateKeyParts(echo.dateKey);
                    return (
                      <button
                        key={echo.dateKey}
                        type="button"
                        className="keepsake-drawer__echo-card"
                        onClick={() => {
                          uiSounds.playTap();
                          onOpenMemory(echo.dateKey);
                        }}
                      >
                        <StitchedStar
                          seed={echo.seed ?? echo.day}
                          variant={echo.favourite ? 'favourite' : 'saved'}
                          threadId={echo.threadId}
                          size={30}
                          interactive={false}
                        />
                        <span className="keepsake-drawer__echo-copy">
                          <span className="keepsake-drawer__echo-meta">
                            {echo.yearsAgo === 1 ? '1 year ago' : `${echo.yearsAgo} years ago`} · {parts.monthName} {parts.year}
                          </span>
                          <span className="keepsake-drawer__echo-text">
                            {echo.text?.trim() || 'Stitched keepsake'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {sealedEntries.length > 0 ? (
              <button
                type="button"
                className="keepsake-drawer__sealed-banner"
                onClick={() => {
                  uiSounds.playTap();
                  onOpenMemory(sealedEntries[0].dateKey);
                }}
              >
                <StitchedStar
                  seed={sealedEntries[0].seed ?? sealedEntries[0].day}
                  variant="saved"
                  threadId={sealedEntries[0].threadId}
                  sealed
                  size={34}
                  interactive={false}
                />
                <span className="keepsake-drawer__echo-copy">
                  <span className="keepsake-drawer__echo-meta">
                    {sealedEntries.length === 1
                      ? '1 sealed star'
                      : `${sealedEntries.length} sealed stars`}
                  </span>
                  <span className="keepsake-drawer__echo-text">
                    Next ribbon unties {formatDateKeyParts(sealedEntries[0].sealedUntil).displayDate}
                  </span>
                </span>
              </button>
            ) : null}

            {favouriteEntries.length > 0 ? (
              <section className="keepsake-drawer__section" aria-label="Kept close">
                <h3 className="keepsake-drawer__subheading">Kept close</h3>
                <div className="keepsake-drawer__fav-shelf">
                  {favouriteEntries.map((entry) => {
                    const parts = formatDateKeyParts(entry.dateKey);
                    return (
                      <button
                        key={entry.dateKey}
                        type="button"
                        className="keepsake-drawer__fav-card"
                        onClick={() => {
                          uiSounds.playTap();
                          onOpenMemory(entry.dateKey);
                        }}
                      >
                        <div className="keepsake-drawer__fav-head">
                          <StitchedStar
                            seed={entry.seed ?? entry.day}
                            variant="favourite"
                            size={28}
                            interactive={false}
                          />
                          <span className="keepsake-drawer__fav-date">
                            {parts.monthName} {parts.day}
                          </span>
                        </div>
                        <p className="keepsake-drawer__fav-snippet">
                          {entry.text?.trim() || 'Scrapbook keepsake'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : snapshot.entries.length > 0 ? (
              <p className="keepsake-drawer__quiet-note">
                Tap the star icon inside any memory to keep one favourite per month close.
              </p>
            ) : null}

            <section className="keepsake-drawer__section" aria-label="Year cloth quilt">
              <div className="keepsake-drawer__quilt-head">
                <div className="keepsake-drawer__quilt-title-row">
                  <h3 className="keepsake-drawer__subheading">Cloth quilt</h3>
                  {yearReveal.stars.length > 0 ? (
                    <button
                      type="button"
                      className="keepsake-drawer__link"
                      onClick={() => {
                        uiSounds.playTap();
                        setRevealOpen(true);
                      }}
                    >
                      Unroll {activeYear} reveal
                    </button>
                  ) : null}
                </div>
                <div className="keepsake-drawer__year-bar" role="group" aria-label="Choose year">
                  <button
                    type="button"
                    className="keepsake-drawer__year-arrow"
                    disabled={activeYearIndex >= quilt.years.length - 1}
                    aria-label="Older year"
                    onClick={() => handleChangeYear(quilt.years[activeYearIndex + 1])}
                  >
                    ‹
                  </button>
                  <div className="keepsake-drawer__year-track">
                    {quilt.years.map((yr) => {
                      const active = yr === activeYear;
                      return (
                        <button
                          key={yr}
                          type="button"
                          aria-pressed={active}
                          className={
                            active
                              ? 'keepsake-drawer__year-pill keepsake-drawer__year-pill--active'
                              : 'keepsake-drawer__year-pill'
                          }
                          onClick={() => handleChangeYear(yr)}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="keepsake-drawer__year-arrow"
                    disabled={activeYearIndex <= 0}
                    aria-label="Newer year"
                    onClick={() => handleChangeYear(quilt.years[activeYearIndex - 1])}
                  >
                    ›
                  </button>
                </div>
              </div>

              <div
                key={activeYear}
                className={`keepsake-drawer__quilt-grid keepsake-drawer__quilt-grid--${yearDirection}`}
              >
                {yearTiles.map((tile, tileIdx) => {
                  const tileTheme = resolveTileTheme(tile.themeId);
                  const isViewed = tile.monthKey === viewedMonthKey;
                  return (
                    <button
                      key={tile.monthKey}
                      type="button"
                      className={
                        isViewed
                          ? 'keepsake-drawer__tile keepsake-drawer__tile--active'
                          : 'keepsake-drawer__tile'
                      }
                      style={{
                        backgroundColor: tileTheme.colors.cloth,
                        color: tileTheme.colors.thread,
                      }}
                      aria-label={`${tile.displayMonth}, ${tile.starCount} ${tile.starCount === 1 ? 'star' : 'stars'}`}
                      onClick={() => {
                        uiSounds.playTap();
                        onSelectMonth(tile.monthKey);
                        onClose();
                      }}
                    >
                      <span className="keepsake-drawer__tile-sky" aria-hidden="true">
                        {tile.stars.map((star, idx) => (
                          <span
                            key={`${tile.monthKey}-${star.day}`}
                            className="keepsake-drawer__tile-dot"
                            style={{
                              ...seededPinPosition(star.seed, idx),
                              backgroundColor: tileTheme.colors.threadGold,
                              animationDelay: `${((tileIdx + idx) % 6) * 0.6}s`,
                            }}
                          />
                        ))}
                      </span>
                      {tile.hasFavourite ? (
                        <span
                          className="keepsake-drawer__tile-fav"
                          style={{ backgroundColor: tileTheme.colors.threadGold }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="keepsake-drawer__tile-label">
                        {tile.shortLabel}
                      </span>
                      <span
                        className="keepsake-drawer__tile-count"
                        style={{ color: tileTheme.colors.threadSoft }}
                      >
                        {tile.starCount === 0
                          ? 'Open sky'
                          : `${tile.starCount} ${tile.starCount === 1 ? 'star' : 'stars'}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {threadTapestry.length > 0 ? (
                <div className="keepsake-drawer__tapestry-wrap">
                  <span className="keepsake-drawer__tapestry-label">
                    {activeYear} thread tapestry
                  </span>
                  <div
                    className="keepsake-drawer__tapestry"
                    role="img"
                    aria-label={`${activeYear} thread colours woven in order`}
                  >
                    {threadTapestry.map((stitch, idx) => (
                      <span
                        key={stitch.dateKey}
                        className={
                          stitch.favourite
                            ? 'keepsake-drawer__tapestry-stitch keepsake-drawer__tapestry-stitch--fav'
                            : 'keepsake-drawer__tapestry-stitch'
                        }
                        style={{
                          backgroundColor: stitch.color || theme.colors.threadGold,
                          transform: `rotate(${(idx % 3 - 1) * 8}deg)`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            <div className="keepsake-drawer__backup-row">
              <span className="keepsake-drawer__backup-copy">
                {formatRelativeBackupAge(snapshot.lastBackupAt)}
              </span>
              <button
                type="button"
                className="keepsake-drawer__link"
                onClick={() => {
                  uiSounds.playTap();
                  onOpenBackup();
                }}
              >
                Back up
              </button>
            </div>
          </section>
        ) : (
          <section
            id={`${uid}-panel-find`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-find`}
            className="keepsake-drawer__panel"
          >
            <div className="keepsake-drawer__search-wrap">
              <input
                type="search"
                className="keepsake-drawer__search"
                aria-label="Search memories or dates"
                placeholder="Search a word, place, or month…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisibleLimit(24);
                }}
              />
              {query ? (
                <button
                  type="button"
                  className="keepsake-drawer__search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    uiSounds.playTap();
                    setQuery('');
                    setVisibleLimit(24);
                  }}
                >
                  <CloseIcon />
                </button>
              ) : null}
            </div>

            {snapshot.entries.length === 0 ? (
              <p className="keepsake-drawer__empty">
                Your saved stars will gather here as you stitch them.
              </p>
            ) : !isBrowsingResults ? (
              <div className="keepsake-drawer__discover">
                <p className="keepsake-drawer__quiet-note">
                  Search by word or date, open a shelf below, or browse every star.
                </p>

                <div className="keepsake-drawer__cat-grid" role="group" aria-label="Memory shelves">
                  {CATEGORY_SHELVES.map((shelf) => {
                    const count = categoryCounts[shelf.id] ?? 0;
                    const ShelfIcon = shelf.Icon;
                    return (
                      <button
                        key={shelf.id}
                        type="button"
                        className="keepsake-drawer__cat-card"
                        disabled={count === 0}
                        onClick={() => {
                          uiSounds.playTap();
                          setActiveFilter(shelf.id);
                          setVisibleLimit(24);
                        }}
                      >
                        <span className="keepsake-drawer__cat-icon">
                          <ShelfIcon />
                        </span>
                        <span className="keepsake-drawer__cat-copy">
                          <span className="keepsake-drawer__cat-label">
                            {shelf.label}
                          </span>
                          <span className="keepsake-drawer__cat-count">
                            {count === 0
                              ? 'None yet'
                              : `${count} ${count === 1 ? 'star' : 'stars'}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="keepsake-drawer__see-all-btn"
                  onClick={() => {
                    uiSounds.playTap();
                    setShowAllStars(true);
                    setVisibleLimit(24);
                  }}
                >
                  See all {snapshot.entries.length} stars
                </button>
              </div>
            ) : (
              <div className="keepsake-drawer__browse">
                <div className="keepsake-drawer__filters" role="group" aria-label="Filter stars">
                  {CATEGORY_SHELVES.map((shelf) => {
                    const active = activeFilter === shelf.id;
                    return (
                      <button
                        key={shelf.id}
                        type="button"
                        aria-pressed={active}
                        className={
                          active
                            ? 'keepsake-drawer__chip keepsake-drawer__chip--active'
                            : 'keepsake-drawer__chip'
                        }
                        onClick={() => {
                          uiSounds.playTap();
                          setActiveFilter(active ? null : shelf.id);
                          setVisibleLimit(24);
                        }}
                      >
                        {shelf.label}
                      </button>
                    );
                  })}
                </div>

                <div className="keepsake-drawer__results-bar">
                  <span className="keepsake-drawer__results-meta" role="status">
                    {filteredEntries.length === 0
                      ? 'No matching stars'
                      : !query.trim() && !activeFilter && showAllStars
                        ? `All ${filteredEntries.length} ${filteredEntries.length === 1 ? 'star' : 'stars'}`
                        : `Showing ${filteredEntries.length} matching ${filteredEntries.length === 1 ? 'star' : 'stars'}`}
                  </span>
                  <button
                    type="button"
                    className="keepsake-drawer__link"
                    onClick={handleResetBrowse}
                  >
                    Back to browse
                  </button>
                </div>

                {filteredEntries.length === 0 ? (
                  <p className="keepsake-drawer__empty">
                    No stars match that search just now.
                  </p>
                ) : (
                  <>
                    <ul className="keepsake-drawer__results">
                      {filteredEntries.slice(0, visibleLimit).map((entry) => {
                        const parts = formatDateKeyParts(entry.dateKey);
                        const sealed = isEntrySealed(entry, today.dateKey);
                        const mediaSum = snapshot.mediaSummaryByDate[entry.dateKey] ?? {};
                        const tags = [];
                        if (sealed) {
                          tags.push('Sealed');
                        } else {
                          if (mediaSum.hasPhoto || mediaSum.hasVideo) tags.push('Media');
                          if (mediaSum.hasSketch) tags.push('Sketch');
                          if (mediaSum.hasVoice) tags.push('Voice');
                          if (entry.sharedWithFriends) tags.push('Shared');
                        }

                        return (
                          <li key={entry.dateKey}>
                            <button
                              type="button"
                              className="keepsake-drawer__result-row"
                              onClick={() => {
                                uiSounds.playTap();
                                onOpenMemory(entry.dateKey);
                              }}
                            >
                              <StitchedStar
                                seed={entry.seed ?? entry.day}
                                variant={entry.favourite ? 'favourite' : 'saved'}
                                threadId={entry.threadId}
                                sealed={sealed}
                                size={28}
                                interactive={false}
                              />
                              <div className="keepsake-drawer__result-copy">
                                <span className="keepsake-drawer__result-date">
                                  {parts.displayDate}, {parts.year}
                                </span>
                                <p className="keepsake-drawer__result-text">
                                  {sealed
                                    ? `Tied shut until ${formatDateKeyParts(entry.sealedUntil).displayDate}`
                                    : entry.text?.trim() || 'Stitched keepsake'}
                                </p>
                                {tags.length > 0 ? (
                                  <span className="keepsake-drawer__result-tags">
                                    {tags.join(' · ')}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    {filteredEntries.length > visibleLimit ? (
                      <button
                        type="button"
                        className="keepsake-drawer__link keepsake-drawer__more-btn"
                        onClick={() => {
                          uiSounds.playTap();
                          setVisibleLimit((n) => n + 24);
                        }}
                      >
                        Show more ({filteredEntries.length - visibleLimit} left)
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {revealOpen ? (
        <YearRevealModal
          year={activeYear}
          mode={yearReveal.mode}
          stars={yearReveal.stars}
          months={snapshot.months}
          availableThemes={availableThemes}
          favouriteThemeId={favouriteThemeId}
          fallbackTheme={theme}
          onOpenMemory={(dateKey) => {
            setRevealOpen(false);
            onOpenMemory(dateKey);
          }}
          onClose={() => setRevealOpen(false)}
        />
      ) : null}
    </UnrollSheet>
  );
}
