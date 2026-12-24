import { useEffect, useMemo, useState } from 'react';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import { getPhotoRotationDeg, normalizePhotoLayout } from '../lib/mediaLayout.js';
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

function CanvasPhotoPrint({ item, tackPrimary, tackSecondary }) {
  const [failedBlob, setFailedBlob] = useState(null);
  const objectUrl = useBlobUrl(item?.blob);
  const layout = normalizePhotoLayout(item?.meta?.layout);
  const rotationDeg = getPhotoRotationDeg(layout);
  const seed = getStarSeed(item?.id ?? 'photo');
  const isFailed = Boolean(item?.blob && failedBlob === item.blob);

  if (!item || (!objectUrl && !isFailed)) return null;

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
          <p className="scrapbook-view__photo-fallback">Photo unavailable</p>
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
