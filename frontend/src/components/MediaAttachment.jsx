import { useEffect, useMemo, useState } from 'react';
import rough from 'roughjs';
import {
  cyclePhotoAlign,
  cyclePhotoSize,
  cyclePhotoTilt,
  getPhotoRotationDeg,
  normalizePhotoLayout,
  turnPhoto90,
} from '../lib/mediaLayout.js';
import { formatDuration } from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import { useTheme } from '../themes/useTheme.js';
import './MediaAttachment.css';

function useBlobUrl(blob) {
  const [urlState, setUrlState] = useState({ blob: null, url: '' });

  useEffect(() => {
    if (!blob) return undefined;

    let cancelled = false;
    const objectUrl = URL.createObjectURL(blob);

    queueMicrotask(() => {
      if (!cancelled) {
        setUrlState({ blob, url: objectUrl });
      }
    });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return blob && urlState.blob === blob ? urlState.url : '';
}

function CornerTack({ seed, color, className }) {
  const paths = useMemo(() => {
    const generator = rough.generator();
    const a = generator.line(3, 15, 16, 3, {
      seed,
      roughness: 1.4,
      stroke: color,
      strokeWidth: 1.6,
      disableMultiStroke: true,
    });
    const b = generator.line(6, 4, 15, 13, {
      seed: seed + 7,
      roughness: 1.4,
      stroke: color,
      strokeWidth: 1.4,
      disableMultiStroke: true,
    });
    return [...generator.toPaths(a), ...generator.toPaths(b)];
  }, [color, seed]);

  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((info, i) => (
        <path
          key={i}
          d={info.d}
          fill="none"
          stroke={info.stroke || color}
          strokeWidth={info.strokeWidth || 1.5}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

const ALIGN_LABELS = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
};

const SIZE_LABELS = {
  small: 'Small',
  medium: 'Medium',
  full: 'Full',
};

function formatTiltLabel(tiltDeg) {
  if (tiltDeg === 0) return 'Flat 0°';
  return tiltDeg > 0 ? `Tilt +${tiltDeg}°` : `Tilt ${tiltDeg}°`;
}

/**
 * Renders a single local media attachment (`photo`, `voice`, or a graceful
 * fallback for future media types such as `video`) without network requests.
 */
export function MediaAttachment({ item, onRemove, onUpdateLayout }) {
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
    const tackPrimary = theme.colors.threadGold;
    const tackSecondary = theme.colors.threadSoft;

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
            className={
              isSideways
                ? `media-attachment__print media-attachment__print--${layout.size} media-attachment__print--turned`
                : `media-attachment__print media-attachment__print--${layout.size}`
            }
            style={{ transform: `rotate(${rotationDeg}deg)` }}
          >
            <CornerTack
              seed={itemSeed}
              color={tackPrimary}
              className="media-attachment__tack media-attachment__tack--tl"
            />
            <img
              className="media-attachment__photo"
              src={objectUrl}
              alt="Saved keepsake photo"
              onError={() => setFailedBlob(item.blob)}
            />
            <CornerTack
              seed={itemSeed + 13}
              color={tackSecondary}
              className="media-attachment__tack media-attachment__tack--br"
            />
          </div>
        ) : null}

        {onUpdateLayout || onRemove ? (
          <div className="media-attachment__controls" role="group" aria-label="Photo placement">
            {onUpdateLayout ? (
              <>
                <button
                  type="button"
                  className="media-attachment__ctrl-btn"
                  aria-label={`Photo position: ${ALIGN_LABELS[layout.align]}. Tap to change.`}
                  onClick={() => onUpdateLayout(item.id, cyclePhotoAlign(layout))}
                >
                  {ALIGN_LABELS[layout.align]}
                </button>
                <button
                  type="button"
                  className="media-attachment__ctrl-btn"
                  aria-label={`Photo size: ${SIZE_LABELS[layout.size]}. Tap to change.`}
                  onClick={() => onUpdateLayout(item.id, cyclePhotoSize(layout))}
                >
                  {SIZE_LABELS[layout.size]}
                </button>
                <button
                  type="button"
                  className="media-attachment__ctrl-btn"
                  aria-label={`Photo angle: ${formatTiltLabel(layout.tiltDeg)}. Tap to change.`}
                  onClick={() => onUpdateLayout(item.id, cyclePhotoTilt(layout))}
                >
                  {formatTiltLabel(layout.tiltDeg)}
                </button>
                <button
                  type="button"
                  className="media-attachment__ctrl-btn"
                  aria-label="Turn photo 90 degrees"
                  onClick={() => onUpdateLayout(item.id, turnPhoto90(layout))}
                >
                  Turn 90°
                </button>
              </>
            ) : null}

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
