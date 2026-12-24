import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import {
  applyPhotoTransform,
  getPhotoRotationDeg,
  normalizePhotoLayout,
} from '../lib/mediaLayout.js';
import { formatDuration } from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import {
  buildStickerRoughPaths,
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
  resolveScrapbookColor,
} from '../lib/stickers.js';
import { useIsDesktopPointer } from '../lib/useIsDesktopPointer.js';
import { useTheme } from '../themes/useTheme.js';
import './MediaAttachment.css';

function unwrapAngleDelta(deltaDeg) {
  let d = deltaDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function getTwoPointerMetrics(pointersMap) {
  const pts = Array.from(pointersMap.values());
  if (pts.length < 2) return null;
  const [a, b] = pts;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    dist: Math.max(12, Math.hypot(dx, dy)),
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
  };
}

function SketchAttachmentView({ item, theme, onEditSketch, onRemove }) {
  const [blobPayload, setBlobPayload] = useState(null);

  const metaStrokes = useMemo(
    () => normalizeScrapbookStrokes(item.meta?.strokes),
    [item.meta?.strokes],
  );
  const metaStickers = useMemo(
    () => normalizeScrapbookStickers(item.meta?.stickers),
    [item.meta?.stickers],
  );

  useEffect(() => {
    if (metaStrokes.length > 0 || metaStickers.length > 0 || !item.blob) return undefined;
    let cancelled = false;
    item.blob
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
        // Keep empty safe view if payload cannot be parsed
      });
    return () => {
      cancelled = true;
    };
  }, [item.blob, metaStickers.length, metaStrokes.length]);

  const itemSeed = getStarSeed(item.id);
  const artwork = useMemo(() => {
    const strokes =
      metaStrokes.length > 0 || metaStickers.length > 0
        ? metaStrokes
        : (blobPayload?.strokes ?? []);
    const stickers =
      metaStrokes.length > 0 || metaStickers.length > 0
        ? metaStickers
        : (blobPayload?.stickers ?? []);
    const generator = rough.generator();
    const w = 360;
    const h = 270;
    const strokeItems = strokes.map((stroke) => {
      const color = resolveScrapbookColor(stroke.color, theme.colors);
      const pts = stroke.points.map(([x, y]) => [(x / 100) * w, (y / 100) * h]);
      if (pts.length === 1) {
        return {
          id: stroke.id,
          color,
          dot: { cx: pts[0][0], cy: pts[0][1], r: Math.max(1.4, stroke.width * 0.72) },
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

    const stickerItems = stickers.map((sticker) => ({
      id: sticker.id,
      px: (sticker.x / 100) * w,
      py: (sticker.y / 100) * h,
      tiltDeg: sticker.tiltDeg,
      built: buildStickerRoughPaths(generator, sticker.kind, {
        size: 32 * sticker.scale,
        color: resolveScrapbookColor(sticker.color, theme.colors),
        accentColor: theme.colors.threadGold,
        seed: getStarSeed(sticker.id),
      }),
    }));

    return { strokeItems, stickerItems };
  }, [blobPayload, metaStickers, metaStrokes, theme.colors]);

  return (
    <div className="media-attachment media-attachment--sketch">
      <div className="media-attachment__sketch-frame">
        <CornerTack
          seed={itemSeed + 3}
          color={theme.colors.threadGold}
          className="media-attachment__tack media-attachment__tack--tl"
        />
        <svg
          className="media-attachment__sketch-svg"
          viewBox="0 0 360 270"
          role="img"
          aria-label="Hand-drawn keepsake sketch"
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
        <CornerTack
          seed={itemSeed + 19}
          color={theme.colors.threadSoft}
          className="media-attachment__tack media-attachment__tack--br"
        />
      </div>

      {onEditSketch || onRemove ? (
        <div className="media-attachment__controls">
          {onEditSketch ? (
            <button
              type="button"
              className="media-attachment__ctrl-btn"
              onClick={() => onEditSketch(item.id)}
            >
              Edit sketch
            </button>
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

/**
 * Renders a single local media attachment (`photo`, `voice`, `sketch`, or a graceful
 * fallback for future media types such as `video`) without network requests.
 */
export function MediaAttachment({ item, onRemove, onUpdateLayout, onEditSketch }) {
  const { theme } = useTheme();
  const isDesktop = useIsDesktopPointer();
  const [failedBlob, setFailedBlob] = useState(null);
  const [liveTransform, setLiveTransform] = useState(null);
  const [isSelected, setIsSelected] = useState(false);
  const objectUrl = useBlobUrl(item?.type === 'sketch' ? null : item?.blob);

  const printRef = useRef(null);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const handleGestureRef = useRef(null);
  const liveRef = useRef(null);

  useEffect(() => {
    if (!isSelected) return undefined;
    const handleOutside = (event) => {
      if (printRef.current && !printRef.current.contains(event.target)) {
        setIsSelected(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') {
        setIsSelected(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isSelected]);

  if (!item) return null;

  if (item.type === 'sketch') {
    return (
      <SketchAttachmentView
        item={item}
        theme={theme}
        onEditSketch={onEditSketch}
        onRemove={onRemove}
      />
    );
  }

  const isFailed = Boolean(item.blob && failedBlob === item.blob);
  const durationText =
    typeof item.meta?.durationMs === 'number'
      ? formatDuration(item.meta.durationMs)
      : null;

  if (item.type === 'photo') {
    const layout = normalizePhotoLayout(item.meta?.layout);
    const activeLayout = liveTransform
      ? applyPhotoTransform(layout, liveTransform)
      : layout;
    const rotationDeg = getPhotoRotationDeg(activeLayout);
    const isSideways = layout.turnDeg % 180 !== 0;
    const itemSeed = getStarSeed(item.id);
    const tackPrimary = theme.colors.threadGold;
    const tackSecondary = theme.colors.threadSoft;
    const isInteractive = Boolean(onUpdateLayout);
    const isDragging = Boolean(liveTransform);

    const anchorGesture = (baseLayout) => {
      if (pointersRef.current.size === 1) {
        const pt = Array.from(pointersRef.current.values())[0];
        gestureRef.current = {
          mode: 'drag',
          startX: pt.x,
          startY: pt.y,
          startOffsetX: baseLayout.offsetX,
          startOffsetY: baseLayout.offsetY,
          startScale: baseLayout.scale,
          startAngle: baseLayout.angleDeg,
        };
      } else if (pointersRef.current.size >= 2) {
        const metrics = getTwoPointerMetrics(pointersRef.current);
        gestureRef.current = {
          mode: 'pinch',
          startDist: metrics.dist,
          startTouchAngle: metrics.angleDeg,
          startMidX: metrics.midX,
          startMidY: metrics.midY,
          startOffsetX: baseLayout.offsetX,
          startOffsetY: baseLayout.offsetY,
          startScale: baseLayout.scale,
          startAngle: baseLayout.angleDeg,
        };
      } else {
        gestureRef.current = null;
      }
    };

    const handlePhotoPointerDown = (event) => {
      if (!isInteractive) return;
      if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
        return;
      }
      setIsSelected(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const current = liveRef.current
        ? applyPhotoTransform(layout, liveRef.current)
        : layout;
      anchorGesture(current);
    };

    const startHandleGesture = (event, mode) => {
      event.stopPropagation();
      if (event.button !== undefined && event.button !== 0) return;
      const box = printRef.current?.getBoundingClientRect();
      if (!box) return;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const current = liveRef.current
        ? applyPhotoTransform(layout, liveRef.current)
        : layout;
      handleGestureRef.current = {
        mode,
        pointerId: event.pointerId,
        cx,
        cy,
        offsetX: current.offsetX,
        offsetY: current.offsetY,
        startScale: current.scale,
        startAngle: current.angleDeg,
        startDist: Math.max(12, Math.hypot(event.clientX - cx, event.clientY - cy)),
        startPointerAngle:
          (Math.atan2(event.clientY - cy, event.clientX - cx) * 180) / Math.PI,
      };
      printRef.current?.setPointerCapture?.(event.pointerId);
    };

    const handlePhotoPointerMove = (event) => {
      if (!isInteractive) return;

      if (handleGestureRef.current && handleGestureRef.current.pointerId === event.pointerId) {
        const hg = handleGestureRef.current;
        let nextPatch;
        if (hg.mode === 'resize') {
          const dist = Math.max(12, Math.hypot(event.clientX - hg.cx, event.clientY - hg.cy));
          nextPatch = {
            offsetX: hg.offsetX,
            offsetY: hg.offsetY,
            scale: hg.startScale * (dist / hg.startDist),
            angleDeg: hg.startAngle,
          };
        } else {
          const pointerAngle =
            (Math.atan2(event.clientY - hg.cy, event.clientX - hg.cx) * 180) / Math.PI;
          let angleDeg = hg.startAngle + unwrapAngleDelta(pointerAngle - hg.startPointerAngle);
          if (event.shiftKey) {
            angleDeg = Math.round(angleDeg / 15) * 15;
          }
          nextPatch = {
            offsetX: hg.offsetX,
            offsetY: hg.offsetY,
            scale: hg.startScale,
            angleDeg,
          };
        }
        const normalized = applyPhotoTransform(layout, nextPatch);
        const compact = {
          offsetX: normalized.offsetX,
          offsetY: normalized.offsetY,
          scale: normalized.scale,
          angleDeg: normalized.angleDeg,
        };
        liveRef.current = compact;
        setLiveTransform(compact);
        return;
      }

      if (!pointersRef.current.has(event.pointerId)) return;
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const g = gestureRef.current;
      if (!g) return;

      let nextPatch;
      if (g.mode === 'pinch' && pointersRef.current.size >= 2) {
        const metrics = getTwoPointerMetrics(pointersRef.current);
        const angleDelta = unwrapAngleDelta(metrics.angleDeg - g.startTouchAngle);
        nextPatch = {
          offsetX: g.startOffsetX + (metrics.midX - g.startMidX),
          offsetY: g.startOffsetY + (metrics.midY - g.startMidY),
          scale: g.startScale * (metrics.dist / g.startDist),
          angleDeg: g.startAngle + angleDelta,
        };
      } else {
        const pt = pointersRef.current.get(event.pointerId);
        nextPatch = {
          offsetX: g.startOffsetX + (pt.x - g.startX),
          offsetY: g.startOffsetY + (pt.y - g.startY),
          scale: g.startScale,
          angleDeg: g.startAngle,
        };
      }

      const normalized = applyPhotoTransform(layout, nextPatch);
      const compact = {
        offsetX: normalized.offsetX,
        offsetY: normalized.offsetY,
        scale: normalized.scale,
        angleDeg: normalized.angleDeg,
      };
      liveRef.current = compact;
      setLiveTransform(compact);
    };

    const handlePhotoPointerEnd = (event) => {
      if (handleGestureRef.current && handleGestureRef.current.pointerId === event.pointerId) {
        handleGestureRef.current = null;
        const committed = liveRef.current;
        liveRef.current = null;
        setLiveTransform(null);
        if (committed && onUpdateLayout) {
          onUpdateLayout(item.id, applyPhotoTransform(layout, committed));
        }
        return;
      }

      if (!pointersRef.current.has(event.pointerId)) return;
      pointersRef.current.delete(event.pointerId);

      if (pointersRef.current.size > 0) {
        const current = liveRef.current
          ? applyPhotoTransform(layout, liveRef.current)
          : layout;
        anchorGesture(current);
        return;
      }

      const committed = liveRef.current;
      liveRef.current = null;
      gestureRef.current = null;
      setLiveTransform(null);

      if (committed && onUpdateLayout) {
        onUpdateLayout(item.id, applyPhotoTransform(layout, committed));
      }
    };

    const handlePhotoKeyDown = (event) => {
      if (!isInteractive || !onUpdateLayout) return;
      let patch = null;
      if (event.key === 'ArrowLeft') patch = { offsetX: layout.offsetX - 6 };
      else if (event.key === 'ArrowRight') patch = { offsetX: layout.offsetX + 6 };
      else if (event.key === 'ArrowUp') patch = { offsetY: layout.offsetY - 6 };
      else if (event.key === 'ArrowDown') patch = { offsetY: layout.offsetY + 6 };
      else if (event.key === '+' || event.key === '=') patch = { scale: layout.scale + 0.1 };
      else if (event.key === '-' || event.key === '_') patch = { scale: layout.scale - 0.1 };
      else if (event.key === 'r') patch = { angleDeg: layout.angleDeg + 15 };
      else if (event.key === 'R') patch = { angleDeg: layout.angleDeg - 15 };
      else if ((event.key === 'Delete' || event.key === 'Backspace') && onRemove) {
        event.preventDefault();
        onRemove(item.id);
        return;
      }
      if (patch) {
        event.preventDefault();
        onUpdateLayout(item.id, applyPhotoTransform(layout, patch));
      }
    };

    const printClasses = [
      'media-attachment__print',
      `media-attachment__print--${layout.size}`,
      isSideways ? 'media-attachment__print--turned' : '',
      isInteractive ? 'media-attachment__print--interactive' : '',
      isDragging ? 'media-attachment__print--dragging' : '',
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
            ref={printRef}
            className={printClasses}
            tabIndex={isInteractive ? 0 : undefined}
            role={isInteractive ? 'group' : undefined}
            aria-label={isInteractive ? 'Keepsake photo' : undefined}
            style={{
              '--item-scale': activeLayout.scale,
              transform: `translate3d(${activeLayout.offsetX}px, ${activeLayout.offsetY}px, 0) rotate(${rotationDeg}deg) scale(${activeLayout.scale})`,
            }}
            onPointerDown={isInteractive ? handlePhotoPointerDown : undefined}
            onPointerMove={isInteractive ? handlePhotoPointerMove : undefined}
            onPointerUp={isInteractive ? handlePhotoPointerEnd : undefined}
            onPointerCancel={isInteractive ? handlePhotoPointerEnd : undefined}
            onKeyDown={isInteractive ? handlePhotoKeyDown : undefined}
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
              draggable={false}
              onError={() => setFailedBlob(item.blob)}
            />
            <CornerTack
              seed={itemSeed + 13}
              color={tackSecondary}
              className="media-attachment__tack media-attachment__tack--br"
            />
            {isDesktop && isInteractive && isSelected ? (
              <div className="media-attachment__transform-box" aria-hidden="true">
                <div className="media-attachment__rotate-stem" />
                <div
                  className="media-attachment__handle media-attachment__handle--rotate"
                  onPointerDown={(ev) => startHandleGesture(ev, 'rotate')}
                />
                <div
                  className="media-attachment__handle media-attachment__handle--nw"
                  onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
                />
                <div
                  className="media-attachment__handle media-attachment__handle--ne"
                  onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
                />
                <div
                  className="media-attachment__handle media-attachment__handle--sw"
                  onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
                />
                <div
                  className="media-attachment__handle media-attachment__handle--se"
                  onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {isInteractive ? (
          <p className="media-attachment__gesture-hint">
            {isDesktop
              ? 'Drag to move · click photo to show resize & rotate handles'
              : 'Drag to move · pinch & twist with two fingers'}
          </p>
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
