import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { getKeepCloseHintSeen, saveKeepCloseHintSeen } from '../db/database.js';
import {
  formatDateKeyParts,
  formatStitchTime,
  getMonthMetadata,
} from '../lib/keepsakeDate.js';
import { getKeepCloseConflict, isEntrySealed } from '../lib/keepsakeDrawer.js';
import { getStarSeed } from '../lib/starField.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { ScrapbookCanvasView } from './ScrapbookCanvasView.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './DayMemoryView.css';

const SaveStarImageModal = lazy(() =>
  import('./SaveStarImageModal.jsx').then((mod) => ({
    default: mod.SaveStarImageModal,
  })),
);

function SaveImageIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      <path d="M12 8.2v6.6" />
      <path d="m9.2 12.1 2.8 2.8 2.8-2.8" />
    </svg>
  );
}

function hasSketchContent(sketch) {
  return Boolean(
    sketch &&
      ((Array.isArray(sketch.strokes) && sketch.strokes.length > 0) ||
        (Array.isArray(sketch.stickers) && sketch.stickers.length > 0)),
  );
}

export function DayMemoryView({
  dateKey,
  entry,
  media = [],
  monthFavourite = null,
  friendStars = [],
  todayDateKey = null,
  isLoading = false,
  error = null,
  canEdit = false,
  onEdit,
  onToggleFavourite,
  onUnsealEntry,
  onClose,
  onRetry,
}) {
  const [selectedFriendKey, setSelectedFriendKey] = useState(null);
  const [saveImageTarget, setSaveImageTarget] = useState(null);
  const [keepCloseConfirm, setKeepCloseConfirm] = useState(null);
  const [keepCloseNotice, setKeepCloseNotice] = useState('');
  const [justKeptClose, setJustKeptClose] = useState(false);
  const [showFirstTimeTip, setShowFirstTimeTip] = useState(false);
  const noticeTimerRef = useRef(null);
  const bloomTimerRef = useRef(null);
  const sawFirstTimeTipRef = useRef(false);
  const parts = formatDateKeyParts(dateKey);
  const seed = entry?.seed ?? getStarSeed(dateKey);

  const dismissFirstTimeTip = () => {
    if (sawFirstTimeTipRef.current) {
      saveKeepCloseHintSeen().catch(() => {});
      sawFirstTimeTipRef.current = false;
    }
    setShowFirstTimeTip(false);
  };

  useEffect(() => {
    return () => {
      clearTimeout(noticeTimerRef.current);
      clearTimeout(bloomTimerRef.current);
      if (sawFirstTimeTipRef.current) {
        saveKeepCloseHintSeen().catch(() => {});
        sawFirstTimeTipRef.current = false;
      }
    };
  }, []);

  const showKeepCloseNotice = (message) => {
    setKeepCloseNotice(message);
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setKeepCloseNotice('');
    }, 3600);
  };

  const handleSheetClose = () => {
    if (saveImageTarget) {
      setSaveImageTarget(null);
      return;
    }
    onClose();
  };

  const renderSaveImageModal = () => {
    if (!saveImageTarget) return null;
    const isFriend = saveImageTarget.kind === 'friend';
    const targetEntry = isFriend ? saveImageTarget.friendStar : entry;
    if (!targetEntry) return null;

    return (
      <Suspense fallback={null}>
        <SaveStarImageModal
          dateKey={dateKey}
          entry={targetEntry}
          media={isFriend ? [] : media}
          friendSketch={isFriend ? saveImageTarget.friendStar.sketch : null}
          authorLabel={
            isFriend ? `From ${saveImageTarget.friendStar.displayName}` : null
          }
          onClose={() => setSaveImageTarget(null)}
        />
      </Suspense>
    );
  };

  const entrySealed = isEntrySealed(entry, todayDateKey);
  const canToggleKeepClose =
    !isLoading && Boolean(entry) && !entrySealed && Boolean(onToggleFavourite);

  useEffect(() => {
    if (!canToggleKeepClose || entry?.favourite) return undefined;
    let cancelled = false;
    getKeepCloseHintSeen()
      .then((seen) => {
        if (cancelled || seen) return;
        sawFirstTimeTipRef.current = true;
        setShowFirstTimeTip(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canToggleKeepClose, entry?.favourite]);

  const activeFriendStar = selectedFriendKey
    ? friendStars.find(
        (item) => `${item.deviceId}-${item.dateKey}` === selectedFriendKey,
      ) ?? null
    : null;

  if (activeFriendStar) {
    const fSeed = activeFriendStar.seed || getStarSeed(activeFriendStar.deviceId);
    const fTime = formatStitchTime(
      activeFriendStar.stitchedTime,
      activeFriendStar.updatedAt,
    );
    const fHasSketch = hasSketchContent(activeFriendStar.sketch);

    return (
      <>
        <UnrollSheet
          ariaLabel={`${activeFriendStar.displayName}'s star for ${parts.displayDate}`}
          onClose={handleSheetClose}
        >
          <article className="day-memory">
            <div className="day-memory__topbar">
              <BackArrowButton
                onClick={() => setSelectedFriendKey(null)}
                label="Back to day"
                seed={fSeed + 3}
              />
              <div className="day-memory__topbar-actions">
                <button
                  type="button"
                  className="day-memory__icon-btn"
                  aria-label="Save star as image"
                  title="Save as image"
                  onClick={() => {
                    uiSounds.playTap();
                    setSaveImageTarget({ kind: 'friend', friendStar: activeFriendStar });
                  }}
                >
                  <SaveImageIcon />
                </button>
                <span className="day-memory__from-badge">
                  From {activeFriendStar.displayName}
                </span>
              </div>
            </div>

            <header className="day-memory__header">
              <h2 className="day-memory__title">{parts.displayDate}</h2>
              <RoughStroke variant="underline" seed={fSeed + 7} width={210} height={13} />
              <p className="day-memory__year">
                <span>{parts.year}</span>
                {fTime ? (
                  <>
                    <span className="day-memory__meta-dot" aria-hidden="true">·</span>
                    <time dateTime={activeFriendStar.stitchedTime || undefined}>
                      stitched at {fTime}
                    </time>
                  </>
                ) : null}
              </p>
            </header>

            <div className="day-memory__star-wrap">
              <StitchedStar
                seed={fSeed}
                variant="saved"
                threadId={activeFriendStar.threadId}
                size={60}
                interactive={false}
              />
            </div>

            <div className="day-memory__body">
              {activeFriendStar.text ? (
                <p className="day-memory__text">{activeFriendStar.text}</p>
              ) : null}

              {fHasSketch ? (
                <div className="day-memory__media">
                  <ScrapbookCanvasView
                    strokes={activeFriendStar.sketch.strokes ?? []}
                    stickers={activeFriendStar.sketch.stickers ?? []}
                  />
                </div>
              ) : null}
            </div>
          </article>
        </UnrollSheet>
        {renderSaveImageModal()}
      </>
    );
  }

  const unsealLabel = entrySealed
    ? formatDateKeyParts(entry.sealedUntil).displayDate
    : null;
  const stitchedTimeLabel = entry
    ? formatStitchTime(entry.stitchedTime, entry.createdAt)
    : null;
  const monthLabel = entry?.monthKey
    ? getMonthMetadata(entry.monthKey).displayMonth
    : '';
  const conflictEntry = getKeepCloseConflict(entry, monthFavourite);

  const commitKeepClose = async (wasSwitch = false) => {
    if (!entry || !onToggleFavourite) return;
    dismissFirstTimeTip();
    setKeepCloseConfirm(null);
    const markingKeepClose = !entry.favourite;
    const result = await onToggleFavourite(entry);
    if (result === null) return;

    if (markingKeepClose) {
      uiSounds.playStitchComplete();
      setJustKeptClose(false);
      clearTimeout(bloomTimerRef.current);
      queueMicrotask(() => setJustKeptClose(true));
      bloomTimerRef.current = setTimeout(() => {
        setJustKeptClose(false);
      }, 950);
      showKeepCloseNotice(
        wasSwitch
          ? `Switched — kept close for ${monthLabel}.`
          : `Marked as kept close for ${monthLabel}.`,
      );
    } else {
      uiSounds.playTap();
      setJustKeptClose(false);
      clearTimeout(bloomTimerRef.current);
      showKeepCloseNotice(`Removed from kept close for ${monthLabel}.`);
    }
  };

  const handleHeroStarPress = () => {
    if (!canToggleKeepClose) return;
    dismissFirstTimeTip();
    if (entry.favourite) {
      commitKeepClose(false);
      return;
    }
    if (conflictEntry) {
      uiSounds.playTap();
      setKeepCloseNotice('');
      setKeepCloseConfirm({
        existingDateKey: conflictEntry.dateKey,
        existingDisplayDate: formatDateKeyParts(conflictEntry.dateKey).displayDate,
        monthLabel,
      });
      return;
    }
    commitKeepClose(false);
  };

  const sketchItem = media.find((item) => item.type === 'sketch') ?? null;
  const canvasMedia = media.filter(
    (item) =>
      (item.type === 'photo' || item.type === 'video') &&
      (item.meta?.layout?.inCanvas || Boolean(sketchItem) || item.type === 'video'),
  );
  const otherMedia = media.filter(
    (item) => item !== sketchItem && !canvasMedia.includes(item),
  );

  return (
    <>
    <UnrollSheet ariaLabel={parts.displayDate} onClose={handleSheetClose}>
      <article className="day-memory">
        <div className="day-memory__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={seed + 3} />

          <div className="day-memory__topbar-actions">
            {!isLoading && entry && !entrySealed ? (
              <button
                type="button"
                className="day-memory__icon-btn"
                aria-label="Save star as image"
                title="Save as image"
                onClick={() => {
                  uiSounds.playTap();
                  setSaveImageTarget({ kind: 'own' });
                }}
              >
                <SaveImageIcon />
              </button>
            ) : null}

            {canEdit && !isLoading && entry && !entrySealed ? (
              <button
                type="button"
                className="day-memory__action"
                onClick={() => {
                  uiSounds.playTap();
                  onEdit?.();
                }}
              >
                <span>Edit</span>
                <RoughStroke variant="small-underline" seed={seed + 5} width={36} height={7} />
              </button>
            ) : null}
          </div>
        </div>

        <header className="day-memory__header">
          <h2 className="day-memory__title">{parts.displayDate}</h2>
          <RoughStroke variant="underline" seed={seed + 7} width={210} height={13} />
          <p className="day-memory__year">
            <span>{parts.year}</span>
            {stitchedTimeLabel ? (
              <>
                <span className="day-memory__meta-dot" aria-hidden="true">·</span>
                <time dateTime={entry?.stitchedTime || undefined}>
                  stitched at {stitchedTimeLabel}
                </time>
              </>
            ) : null}
          </p>
        </header>

        <div className="day-memory__star-wrap">
          <div
            className={
              justKeptClose
                ? 'day-memory__star-stage day-memory__star-stage--celebrate'
                : 'day-memory__star-stage'
            }
          >
            <span className="day-memory__star-bloom" aria-hidden="true" />
            <StitchedStar
              seed={seed}
              variant={entry?.favourite ? 'favourite' : 'saved'}
              threadId={entry?.threadId}
              sealed={entrySealed}
              size={68}
              interactive={canToggleKeepClose}
              label={
                entry?.favourite
                  ? `Kept close for ${monthLabel}. Tap to remove.`
                  : `Tap to keep this star close for ${monthLabel}.`
              }
              onPress={canToggleKeepClose ? handleHeroStarPress : undefined}
            />
          </div>

          {keepCloseConfirm ? (
            <div
              className="day-memory__keep-confirm"
              role="region"
              aria-label="Switch kept close star"
            >
              <svg
                className="day-memory__swap-art"
                width="132"
                height="40"
                viewBox="0 0 132 40"
                fill="none"
                aria-hidden="true"
              >
                <path
                  className="day-memory__swap-arc"
                  d="M28 24 C48 6, 84 6, 104 24"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
                <path
                  className="day-memory__swap-old"
                  d="M24 14 L26.4 20 L32.8 20.6 L27.9 24.7 L29.4 31 L24 27.6 L18.6 31 L20.1 24.7 L15.2 20.6 L21.6 20 Z"
                  fill="currentColor"
                />
                <g className="day-memory__swap-new">
                  <path
                    d="M108 11 L110.8 18.2 L118.4 18.9 L112.6 23.8 L114.4 31.2 L108 27.1 L101.6 31.2 L103.4 23.8 L97.6 18.9 L105.2 18.2 Z"
                    fill="currentColor"
                  />
                  <circle cx="122" cy="11" r="1.8" fill="currentColor" className="day-memory__swap-spark" />
                  <circle cx="94" cy="12" r="1.4" fill="currentColor" className="day-memory__swap-spark day-memory__swap-spark--b" />
                </g>
              </svg>

              <p className="day-memory__keep-confirm-heading">
                Keep this day close instead?
              </p>
              <p className="day-memory__keep-confirm-text">
                {keepCloseConfirm.monthLabel} already holds{' '}
                <span>{keepCloseConfirm.existingDisplayDate}</span> close. Would
                you like to tuck this star in its place?
              </p>

              <div className="day-memory__keep-confirm-actions">
                <div className="day-memory__keep-primary-wrap">
                  <RoughPatch seed={seed + 61} tone="gold">
                    <button
                      type="button"
                      className="day-memory__keep-primary"
                      onClick={() => commitKeepClose(true)}
                    >
                      Keep this one
                    </button>
                  </RoughPatch>
                </div>
                <button
                  type="button"
                  className="day-memory__keep-secondary"
                  onClick={() => {
                    uiSounds.playTap();
                    setKeepCloseConfirm(null);
                  }}
                >
                  <span>Keep the other</span>
                  <RoughStroke
                    variant="small-underline"
                    seed={seed + 67}
                    width={96}
                    height={7}
                  />
                </button>
              </div>
            </div>
          ) : keepCloseNotice ? (
            <p className="day-memory__keep-notice" role="status">
              {keepCloseNotice}
            </p>
          ) : showFirstTimeTip && canToggleKeepClose ? (
            <div className="day-memory__first-tip" role="note">
              <p className="day-memory__first-tip-text">
                Tip: tap the star above anytime to keep one special day close for the month.
              </p>
              <button
                type="button"
                className="day-memory__first-tip-btn"
                onClick={() => {
                  uiSounds.playTap();
                  dismissFirstTimeTip();
                }}
              >
                <span>Got it</span>
                <RoughStroke
                  variant="small-underline"
                  seed={seed + 43}
                  width={42}
                  height={6}
                />
              </button>
            </div>
          ) : null}
        </div>

        {isLoading ? (
          <p className="day-memory__status" role="status">
            Unrolling this star…
          </p>
        ) : error ? (
          <div className="day-memory__error" role="alert">
            <p className="day-memory__error-text">{error}</p>
            {onRetry ? (
              <button type="button" className="day-memory__action" onClick={onRetry}>
                <span>Try again</span>
                <RoughStroke variant="small-underline" seed={seed + 11} width={66} height={7} />
              </button>
            ) : null}
          </div>
        ) : entry || friendStars.length > 0 ? (
          <div className="day-memory__body">
            {entry && entrySealed ? (
              <div className="day-memory__sealed-card">
                <svg
                  className="day-memory__sealed-icon"
                  width="54"
                  height="54"
                  viewBox="0 0 64 64"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M6 25 H58"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    opacity="0.24"
                  />
                  <path
                    d="M27 28 C23 39 18 47 13 55 L19 52 L22 57 C27 48 30 39 31.5 29 Z"
                    fill="currentColor"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M37 28 C41 39 46 47 51 55 L45 52 L42 57 C37 48 34 39 32.5 29 Z"
                    fill="currentColor"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M32 25 C22 10 9 14 11 24 C12.5 31 23 30 32 25 Z"
                    fill="currentColor"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M17.5 22.8 C21 22 25 22.8 28.5 24.4"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.65"
                  />
                  <path
                    d="M32 25 C42 10 55 14 53 24 C51.5 31 41 30 32 25 Z"
                    fill="currentColor"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M46.5 22.8 C43 22 39 22.8 35.5 24.4"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.65"
                  />
                  <rect
                    x="27.5"
                    y="20.5"
                    width="9"
                    height="9"
                    rx="3"
                    fill="currentColor"
                    stroke="var(--cloth-light)"
                    strokeWidth="1.6"
                  />
                </svg>
                <p className="day-memory__sealed-title">
                  Tied shut until {unsealLabel}
                </p>
                <p className="day-memory__sealed-note">
                  This star is resting safely under a ribbon until month&apos;s end.
                </p>
                {onUnsealEntry ? (
                  <button
                    type="button"
                    className="day-memory__unseal-btn"
                    onClick={() => {
                      uiSounds.playTap();
                      onUnsealEntry(entry);
                    }}
                  >
                    Untie ribbon early
                  </button>
                ) : null}
              </div>
            ) : entry ? (
              <>
                {entry.text ? <p className="day-memory__text">{entry.text}</p> : null}

                {sketchItem || canvasMedia.length > 0 || otherMedia.length > 0 ? (
                  <div className="day-memory__media">
                    {sketchItem || canvasMedia.length > 0 ? (
                      <ScrapbookCanvasView
                        photos={canvasMedia}
                        sketchItem={sketchItem}
                        strokes={sketchItem?.meta?.strokes}
                        stickers={sketchItem?.meta?.stickers}
                      />
                    ) : null}
                    {otherMedia.map((item) => (
                      <MediaAttachment key={item.id} item={item} />
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}

            {friendStars.length > 0 ? (
              <section
                className={
                  entry
                    ? 'day-memory__friends day-memory__friends--divided'
                    : 'day-memory__friends'
                }
                aria-label="From your circle"
              >
                <h3 className="day-memory__friends-heading">From your circle</h3>
                <ul className="day-memory__friends-list">
                  {friendStars.map((friendStar) => {
                    const fKey = `${friendStar.deviceId}-${friendStar.dateKey}`;
                    const fTime = formatStitchTime(
                      friendStar.stitchedTime,
                      friendStar.updatedAt,
                    );
                    const fHasSketch = hasSketchContent(friendStar.sketch);
                    return (
                      <li key={fKey}>
                        <button
                          type="button"
                          className="day-memory__friend-card day-memory__friend-card--btn"
                          onClick={() => {
                            uiSounds.playTap();
                            setSelectedFriendKey(fKey);
                          }}
                        >
                          <div className="day-memory__friend-head">
                            <StitchedStar
                              seed={friendStar.seed || getStarSeed(friendStar.deviceId)}
                              variant="saved"
                              threadId={friendStar.threadId}
                              size={28}
                              interactive={false}
                            />
                            <div className="day-memory__friend-meta">
                              <span className="day-memory__friend-name">
                                {friendStar.displayName}
                              </span>
                              {fTime ? (
                                <span className="day-memory__friend-time">
                                  stitched at {fTime}
                                </span>
                              ) : null}
                            </div>
                            <span className="day-memory__friend-open" aria-hidden="true">
                              Open →
                            </span>
                          </div>
                          {friendStar.text ? (
                            <p className="day-memory__friend-text day-memory__friend-text--clamp">
                              {friendStar.text}
                            </p>
                          ) : null}
                          {fHasSketch ? (
                            <span className="day-memory__friend-cue">
                              Includes scrapbook drawing
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
          </div>
        ) : (
          <p className="day-memory__status">Nothing stitched for this day yet.</p>
        )}
      </article>
    </UnrollSheet>
    {renderSaveImageModal()}
    </>
  );
}
