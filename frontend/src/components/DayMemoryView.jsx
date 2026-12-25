import { useState } from 'react';
import { formatDateKeyParts, formatStitchTime } from '../lib/keepsakeDate.js';
import { isEntrySealed } from '../lib/keepsakeDrawer.js';
import { getStarSeed } from '../lib/starField.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { ScrapbookCanvasView } from './ScrapbookCanvasView.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './DayMemoryView.css';

function FavouriteStarIcon({ filled = false }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 3.2 2.65 5.42 5.95.86-4.3 4.2 1.02 5.92L12 16.8l-5.32 2.8 1.02-5.92-4.3-4.2 5.95-.86Z" />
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
  const parts = formatDateKeyParts(dateKey);
  const seed = entry?.seed ?? getStarSeed(dateKey);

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
      <UnrollSheet
        ariaLabel={`${activeFriendStar.displayName}'s star for ${parts.displayDate}`}
        onClose={onClose}
      >
        <article className="day-memory">
          <div className="day-memory__topbar">
            <BackArrowButton
              onClick={() => setSelectedFriendKey(null)}
              label="Back to day"
              seed={fSeed + 3}
            />
            <span className="day-memory__from-badge">
              From {activeFriendStar.displayName}
            </span>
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
    );
  }

  const entrySealed = isEntrySealed(entry, todayDateKey);
  const unsealLabel = entrySealed
    ? formatDateKeyParts(entry.sealedUntil).displayDate
    : null;
  const stitchedTimeLabel = entry
    ? formatStitchTime(entry.stitchedTime, entry.createdAt)
    : null;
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
    <UnrollSheet ariaLabel={parts.displayDate} onClose={onClose}>
      <article className="day-memory">
        <div className="day-memory__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={seed + 3} />

          <div className="day-memory__topbar-actions">
            {!isLoading && entry && !entrySealed && onToggleFavourite ? (
              <button
                type="button"
                className={
                  entry.favourite
                    ? 'day-memory__fav-btn day-memory__fav-btn--active'
                    : 'day-memory__fav-btn'
                }
                aria-pressed={Boolean(entry.favourite)}
                aria-label={
                  entry.favourite
                    ? "Remove as this month's favourite star"
                    : "Keep close as this month's favourite star"
                }
                title={
                  entry.favourite ? 'Kept close this month' : 'Keep close this month'
                }
                onClick={() => {
                  uiSounds.playTap();
                  onToggleFavourite(entry);
                }}
              >
                <FavouriteStarIcon filled={Boolean(entry.favourite)} />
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
          <StitchedStar
            seed={seed}
            variant={entry?.favourite ? 'favourite' : 'saved'}
            threadId={entry?.threadId}
            sealed={entrySealed}
            size={60}
            interactive={false}
          />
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
  );
}
