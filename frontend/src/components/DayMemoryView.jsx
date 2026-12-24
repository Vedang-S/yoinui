import { formatDateKeyParts, formatStitchTime } from '../lib/keepsakeDate.js';
import { getStarSeed } from '../lib/starField.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { ScrapbookCanvasView } from './ScrapbookCanvasView.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './DayMemoryView.css';

export function DayMemoryView({
  dateKey,
  entry,
  media = [],
  isLoading = false,
  error = null,
  canEdit = false,
  onEdit,
  onClose,
  onRetry,
}) {
  const parts = formatDateKeyParts(dateKey);
  const seed = entry?.seed ?? getStarSeed(dateKey);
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

          {canEdit && !isLoading && entry ? (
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
            variant="saved"
            threadId={entry?.threadId}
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
        ) : entry ? (
          <div className="day-memory__body">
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
          </div>
        ) : (
          <p className="day-memory__status">Nothing stitched for this day yet.</p>
        )}
      </article>
    </UnrollSheet>
  );
}
