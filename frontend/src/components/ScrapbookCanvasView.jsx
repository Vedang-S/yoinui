import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import { getPhotoRotationDeg, normalizePhotoLayout } from '../lib/mediaLayout.js';
import { formatDuration } from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import {
  buildStickerRoughPaths,
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
  resolveScrapbookColor,
} from '../lib/stickers.js';
import { useTheme } from '../themes/useTheme.js';
import './ScrapbookCanvasView.css';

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
      strokeWidth: 1.5,
      disableMultiStroke: true,
    });
    const b = generator.line(6, 4, 15, 13, {
      seed: seed + 7,
      roughness: 1.4,
      stroke: color,
      strokeWidth: 1.35,
      disableMultiStroke: true,
    });
    return [...generator.toPaths(a), ...generator.toPaths(b)];
  }, [color, seed]);

  return (
    <svg
      className={className}
      width="18"
      height="18"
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
          strokeWidth={info.strokeWidth || 1.4}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

function PlayMiniIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 5.5v13l11-6.5Z" />
    </svg>
  );
}

function PauseMiniIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4.5" height="14" rx="1" />
      <rect x="13.5" y="5" width="4.5" height="14" rx="1" />
    </svg>
  );
}

function VolumeOnIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function VolumeOffIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4Z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </svg>
  );
}

function CanvasPhotoPrint({ item, tackPrimary, tackSecondary }) {
  const videoRef = useRef(null);
  const [failedBlob, setFailedBlob] = useState(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(() =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches),
  );
  const objectUrl = useBlobUrl(item?.blob);
  const layout = normalizePhotoLayout(item?.meta?.layout);
  const rotationDeg = getPhotoRotationDeg(layout);
  const seed = getStarSeed(item?.id ?? 'photo');
  const isVideo = item?.type === 'video';
  const isFailed = Boolean(item?.blob && failedBlob === item.blob);

  const reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  if (!item || (!objectUrl && !isFailed)) return null;

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  };

  const handleToggleMute = () => {
    const el = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && el.paused) {
        el.play().catch(() => {});
        setIsPaused(false);
      }
    }
  };

  const durationLabel =
    isVideo && typeof item.meta?.durationMs === 'number'
      ? formatDuration(item.meta.durationMs)
      : null;

  return (
    <div
      className="scrapbook-view__photo-wrap"
      style={{
        left: `${layout.canvasX}%`,
        top: `${layout.canvasY}%`,
        width: `${layout.canvasWidthPct}%`,
        transform: `translate(-50%, -50%) rotate(${rotationDeg}deg) scale(${layout.scale})`,
      }}
    >
      <div className="scrapbook-view__photo-frame">
        <CornerTack
          seed={seed}
          color={tackPrimary}
          className="scrapbook-view__photo-tack scrapbook-view__photo-tack--tl"
        />
        {isFailed ? (
          <p className="scrapbook-view__photo-fallback">
            {isVideo ? 'Video unavailable' : 'Photo unavailable'}
          </p>
        ) : isVideo ? (
          <div className="scrapbook-view__media-box">
            <video
              ref={videoRef}
              className="scrapbook-view__photo-img"
              src={objectUrl}
              loop
              playsInline
              muted={isMuted}
              autoPlay={!reducedMotion}
              disablePictureInPicture
              aria-label="Saved keepsake video clip"
              onPlay={() => setIsPaused(false)}
              onPause={() => setIsPaused(true)}
              onError={() => setFailedBlob(item.blob)}
            />
            {durationLabel ? (
              <span className="scrapbook-view__duration" aria-hidden="true">
                {durationLabel}
              </span>
            ) : null}
            <div className="scrapbook-view__video-controls">
              <button
                type="button"
                className="scrapbook-view__video-btn"
                aria-label={isPaused ? 'Play video clip' : 'Pause video clip'}
                title={isPaused ? 'Play' : 'Pause'}
                onClick={handleTogglePlay}
              >
                {isPaused ? <PlayMiniIcon /> : <PauseMiniIcon />}
              </button>
              <button
                type="button"
                className="scrapbook-view__video-btn"
                aria-label={isMuted ? 'Unmute video clip' : 'Mute video clip'}
                title={isMuted ? 'Unmute' : 'Mute'}
                onClick={handleToggleMute}
              >
                {isMuted ? <VolumeOffIcon /> : <VolumeOnIcon />}
              </button>
            </div>
          </div>
        ) : (
          <img
            className="scrapbook-view__photo-img"
            src={objectUrl}
            alt="Saved keepsake photo"
            draggable={false}
            onError={() => setFailedBlob(item.blob)}
          />
        )}
        <CornerTack
          seed={seed + 13}
          color={tackSecondary}
          className="scrapbook-view__photo-tack scrapbook-view__photo-tack--br"
        />
      </div>
    </div>
  );
}

/**
 * Read-only unified scrapbook view displaying positioned photos underneath
 * dynamic contrast-aware Rough.js sketches and handmade stickers.
 */
export function ScrapbookCanvasView({
  photos = [],
  sketchItem = null,
  strokes = null,
  stickers = null,
  aspectRatio = '4 / 3',
  compact = false,
  ariaLabel = 'Scrapbook keepsake page',
}) {
  const { theme } = useTheme();
  const [blobPayload, setBlobPayload] = useState(null);

  const metaStrokes = useMemo(
    () => normalizeScrapbookStrokes(strokes ?? sketchItem?.meta?.strokes),
    [sketchItem?.meta?.strokes, strokes],
  );
  const metaStickers = useMemo(
    () => normalizeScrapbookStickers(stickers ?? sketchItem?.meta?.stickers),
    [sketchItem?.meta?.stickers, stickers],
  );

  useEffect(() => {
    if (
      metaStrokes.length > 0 ||
      metaStickers.length > 0 ||
      !sketchItem?.blob
    ) {
      return undefined;
    }
    let cancelled = false;
    sketchItem.blob
      .text()
      .then((raw) => {
        if (cancelled) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setBlobPayload({
            strokes: normalizeScrapbookStrokes(parsed.strokes),
            stickers: normalizeScrapbookStickers(parsed.stickers),
          });
        }
      })
      .catch(() => {
        // Ignore unreadable fallback blob safely
      });
    return () => {
      cancelled = true;
    };
  }, [metaStickers.length, metaStrokes.length, sketchItem?.blob]);

  const colors = theme.colors;
  const viewBoxW = 360;
  const viewBoxH = 270;

  const visibleGold = useMemo(
    () => ensureVisibleInkColor(colors.threadGold, colors.cloth, 3.4),
    [colors.cloth, colors.threadGold],
  );
  const visibleSoft = useMemo(
    () => ensureVisibleInkColor(colors.threadSoft, colors.cloth, 3.0),
    [colors.cloth, colors.threadSoft],
  );

  const artwork = useMemo(() => {
    const activeStrokes =
      metaStrokes.length > 0 || metaStickers.length > 0
        ? metaStrokes
        : (blobPayload?.strokes ?? []);
    const activeStickers =
      metaStrokes.length > 0 || metaStickers.length > 0
        ? metaStickers
        : (blobPayload?.stickers ?? []);
    const generator = rough.generator();

    const strokeItems = activeStrokes.map((stroke) => {
      const color = resolveScrapbookColor(stroke.color, colors, {
        backgroundHex: colors.cloth,
        minContrast: 3.4,
      });
      const pts = stroke.points.map(([x, y]) => [
        (x / 100) * viewBoxW,
        (y / 100) * viewBoxH,
      ]);
      if (pts.length === 1) {
        return {
          id: stroke.id,
          color,
          dot: {
            cx: pts[0][0],
            cy: pts[0][1],
            r: Math.max(1.5, stroke.width * 0.72),
          },
          paths: [],
        };
      }
      const drawable = generator.curve(pts, {
        seed: getStarSeed(stroke.id),
        roughness: 1.0,
        bowing: 0.7,
        stroke: color,
        strokeWidth: stroke.width,
        disableMultiStroke: true,
      });
      return {
        id: stroke.id,
        color,
        dot: null,
        paths: generator.toPaths(drawable).map((info) => ({
          d: info.d,
          stroke: info.stroke || color,
          strokeWidth: info.strokeWidth || stroke.width,
        })),
      };
    });

    const stickerItems = activeStickers.map((sticker) => ({
      id: sticker.id,
      px: (sticker.x / 100) * viewBoxW,
      py: (sticker.y / 100) * viewBoxH,
      tiltDeg: sticker.tiltDeg,
      built: buildStickerRoughPaths(generator, sticker.kind, {
        size: 32 * sticker.scale,
        color: resolveScrapbookColor(sticker.color, colors, {
          backgroundHex: colors.cloth,
          minContrast: 3.4,
        }),
        accentColor: visibleGold,
        seed: getStarSeed(sticker.id),
      }),
    }));

    return { strokeItems, stickerItems };
  }, [blobPayload, colors, metaStickers, metaStrokes, visibleGold]);

  const frameSeed = getStarSeed(
    sketchItem?.id ?? photos[0]?.id ?? 'scrapbook-view',
  );

  return (
    <div
      className={compact ? 'scrapbook-view scrapbook-view--compact' : 'scrapbook-view'}
      style={{ aspectRatio }}
      role="group"
      aria-label={ariaLabel}
    >
      <CornerTack
        seed={frameSeed + 3}
        color={visibleGold}
        className="scrapbook-view__tack scrapbook-view__tack--tl"
      />
      <div className="scrapbook-view__surface">
        {photos.length > 0 ? (
          <div className="scrapbook-view__photos">
            {photos.map((photo) => (
              <CanvasPhotoPrint
                key={photo.id}
                item={photo}
                tackPrimary={visibleGold}
                tackSecondary={visibleSoft}
              />
            ))}
          </div>
        ) : null}

        <svg
          className="scrapbook-view__svg"
          viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
          aria-hidden="true"
          focusable="false"
        >
          {artwork.strokeItems.map((stroke) => (
            <g key={stroke.id}>
              {stroke.dot ? (
                <circle
                  cx={stroke.dot.cx}
                  cy={stroke.dot.cy}
                  r={stroke.dot.r}
                  fill={stroke.color}
                />
              ) : null}
              {stroke.paths.map((info, i) => (
                <path
                  key={`sp-${i}`}
                  d={info.d}
                  fill="none"
                  stroke={info.stroke}
                  strokeWidth={info.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          ))}
          {artwork.stickerItems.map((sticker) => (
            <g
              key={sticker.id}
              transform={`translate(${sticker.px} ${sticker.py}) rotate(${sticker.tiltDeg})`}
            >
              {sticker.built.paths.map((info, i) => (
                <path
                  key={`skp-${i}`}
                  d={info.d}
                  fill={info.fill}
                  stroke={info.stroke}
                  strokeWidth={info.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {sticker.built.dots.map((dot, i) => (
                <circle
                  key={`skd-${i}`}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={dot.r}
                  fill={dot.fill}
                />
              ))}
            </g>
          ))}
        </svg>
      </div>
      <CornerTack
        seed={frameSeed + 19}
        color={visibleSoft}
        className="scrapbook-view__tack scrapbook-view__tack--br"
      />
    </div>
  );
}
