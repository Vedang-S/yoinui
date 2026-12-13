import { formatDateKeyParts } from '../lib/keepsakeDate.js';
import { getStarSeed } from '../lib/starField.js';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughStroke } from './RoughStroke.jsx';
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

  return (
    <UnrollSheet ariaLabel={parts.displayDate} onClose={onClose}>
      <article className="day-memory">
        <div className="day-memory__topbar">
          <button type="button" className="day-memory__action" onClick={onClose}>
            <span>Back to sky</span>
            <RoughStroke variant="small-underline" seed={seed + 3} width={76} height={7} />
          </button>

          {canEdit && !isLoading && entry ? (
            <button type="button" className="day-memory__action" onClick={onEdit}>
              <span>Edit</span>
              <RoughStroke variant="small-underline" seed={seed + 5} width={36} height={7} />
            </button>
          ) : null}
        </div>

        <header className="day-memory__header">
          <h2 className="day-memory__title">{parts.displayDate}</h2>
          <RoughStroke variant="underline" seed={seed + 7} width={210} height={13} />
          <p className="day-memory__year">{parts.year}</p>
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

            {media.length > 0 ? (
              <div className="day-memory__media">
                {media.map((item) => (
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
