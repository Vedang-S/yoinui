import { useState } from 'react';
import { useBlobUrl } from '../hooks/useBlobUrl.js';
import { getPhotoRotationDeg, normalizePhotoLayout } from '../lib/mediaLayout.js';
import { formatDuration } from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import { useTheme } from '../themes/useTheme.js';
import { CornerTack } from './StitchIcons.jsx';
import './MediaAttachment.css';

/**
 * Renders a single local media attachment (`voice`, read-only legacy standalone
 * `photo`, or a graceful fallback for future media types) without network requests.
 */
export function MediaAttachment({ item, onRemove }) {
  const { theme } = useTheme();
  const [failedBlob, setFailedBlob] = useState(null);
  const objectUrl = useBlobUrl(item?.blob);

  if (!item) return null;

  const isFailed = Boolean(item.blob && failedBlob === item.blob);
  const durationText =
    typeof item.meta?.durationMs === 'number'
      ? formatDuration(item.meta.durationMs)
      : null;

  if (item.type === 'photo') {
    const layout = normalizePhotoLayout(item.meta?.layout);
    const rotationDeg = getPhotoRotationDeg(layout);
    const isSideways = layout.turnDeg % 180 !== 0;
    const itemSeed = getStarSeed(item.id);
    const printClasses = [
      'media-attachment__print',
      `media-attachment__print--${layout.size}`,
      isSideways ? 'media-attachment__print--turned' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={`media-attachment media-attachment--photo media-attachment--align-${layout.align}`}
      >
        {isFailed ? (
          <p className="media-attachment__fallback">
            This photo couldn&apos;t be displayed on this device.
          </p>
        ) : objectUrl ? (
          <div
            className={printClasses}
            style={{
              transform: `translate3d(${layout.offsetX}px, ${layout.offsetY}px, 0) rotate(${rotationDeg}deg) scale(${layout.scale})`,
            }}
          >
            <CornerTack
              seed={itemSeed}
              color={theme.colors.threadGold}
              size={20}
              strokeWidth={1.6}
              className="media-attachment__tack media-attachment__tack--tl"
            />
            <img
              className="media-attachment__photo"
              src={objectUrl}
              alt="Saved keepsake photo"
              draggable={false}
              onError={() => setFailedBlob(item.blob)}
            />
            <CornerTack
              seed={itemSeed + 13}
              color={theme.colors.threadSoft}
              size={20}
              strokeWidth={1.6}
              className="media-attachment__tack media-attachment__tack--br"
            />
          </div>
        ) : null}

        {onRemove ? (
          <div className="media-attachment__controls">
            <button
              type="button"
              className="media-attachment__remove"
              onClick={() => onRemove(item.id)}
            >
              Remove
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`media-attachment media-attachment--${item.type}`}>
      {item.type === 'voice' ? (
        isFailed ? (
          <p className="media-attachment__fallback">
            This voice note couldn&apos;t be played on this device.
          </p>
        ) : (
          <div className="media-attachment__voice">
            <div className="media-attachment__voice-meta">
              <span className="media-attachment__voice-label">Voice note</span>
              {durationText ? (
                <span className="media-attachment__voice-duration">{durationText}</span>
              ) : null}
            </div>
            {objectUrl ? (
              <audio
                className="media-attachment__audio"
                src={objectUrl}
                controls
                preload="metadata"
                onError={() => setFailedBlob(item.blob)}
              />
            ) : null}
          </div>
        )
      ) : (
        <p className="media-attachment__fallback">
          Saved {item.type} keepsake ({item.mimeType || 'media'}).
        </p>
      )}

      {onRemove ? (
        <button
          type="button"
          className="media-attachment__remove"
          onClick={() => onRemove(item.id)}
        >
          Remove
        </button>
      ) : null}
    </div>
  );
}
