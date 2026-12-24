import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { ensureVisibleInkColor } from '../lib/colorContrast.js';
import {
  applyCanvasPhotoTransform,
  getPhotoRotationDeg,
  normalizePhotoLayout,
} from '../lib/mediaLayout.js';
import { formatDuration } from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import {
  buildStickerRoughPaths,
  hitTestStroke,
  normalizeScrapbookStickers,
  normalizeScrapbookStrokes,
  resolveScrapbookColor,
  simplifyStrokePoints,
  STICKER_LIBRARY,
} from '../lib/stickers.js';
import { uiSounds } from '../lib/uiSounds.js';
import { useIsDesktopPointer } from '../lib/useIsDesktopPointer.js';
import './ScrapbookDrawPad.css';

function createItemId(prefix, seq) {
  const rand = Math.floor(Math.random() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `${prefix}-${Date.now().toString(36)}-${seq}-${rand}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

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

function MoveIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3" />
      <path d="M2 12h20M12 2v20" />
    </svg>
  );
}

function BrushIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 14.5 19.2 4.8a2.1 2.1 0 0 1 3 3L12.5 17.5" />
      <path d="M9.5 14.5c-2.2-.8-4.5.4-5.2 2.7-.4 1.3-1 2.3-2.3 2.8 1.5.7 3.8.9 5.5.2 2.3-.9 3.1-3.4 2-5.7Z" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 20H7L3 16a2 2 0 0 1 0-2.8L13.6 2.6a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L11.8 20" />
      <path d="m7.5 8.5 8 8" />
    </svg>
  );
}

function StickerIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10.5L21 15.5V5a2 2 0 0 0-2-2Z" />
      <path d="M15 21v-4a2 2 0 0 1 2-2h4" />
      <path d="m9.5 9.2 1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3Z" />
    </svg>
  );
}

function BrushSizeIcon({ bold = false }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.5 2.5" opacity="0.55" />
      <circle cx="12" cy="12" r={bold ? 4.8 : 2.3} fill="currentColor" />
    </svg>
  );
}

function AddMediaIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="15" height="14" rx="2.2" />
      <circle cx="8" cy="10" r="1.4" />
      <path d="m3 16 4-4 3.2 3.2L13 12l5 5" />
      <path d="M20 4v6M17 7h6" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function TrashIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    </svg>
  );
}

function CornerTack({ seed, color, className }) {
  const paths = useMemo(() => {
    const generator = rough.generator();
    const a = generator.line(3, 15, 16, 3, {
      seed,
      roughness: 1.4,
      stroke: color,
      strokeWidth: 1.45,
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
      width="16"
      height="16"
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

function MiniStickerPreview({ kind, color, accentColor, seed }) {
  const built = useMemo(() => {
    const generator = rough.generator();
    return buildStickerRoughPaths(generator, kind, {
      size: 24,
      color,
      accentColor,
      seed,
    });
  }, [accentColor, color, kind, seed]);

  return (
    <svg
      width="28"
      height="28"
      viewBox="-16 -16 32 32"
      aria-hidden="true"
      focusable="false"
    >
      {built.paths.map((info, i) => (
        <path
          key={`p-${i}`}
          d={info.d}
          stroke={info.stroke}
          strokeWidth={info.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={info.fill}
        />
      ))}
      {built.dots.map((dot, i) => (
        <circle key={`d-${i}`} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.fill} />
      ))}
    </svg>
  );
}

function InteractiveCanvasPhoto({
  item,
  stageRef,
  isArrangeMode,
  isSelected,
  isDesktop,
  externalLivePatch,
  tackPrimary,
  tackSecondary,
  onSelect,
  onCommitLayout,
  onRemove,
}) {
  const wrapRef = useRef(null);
  const objectUrl = useBlobUrl(item?.blob);
  const [livePatch, setLivePatch] = useState(null);
  const [failedBlob, setFailedBlob] = useState(null);

  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const handleGestureRef = useRef(null);
  const liveRef = useRef(null);

  const layout = normalizePhotoLayout(item?.meta?.layout);
  const mergedPatch = externalLivePatch ?? livePatch;
  const active = mergedPatch ? applyCanvasPhotoTransform(layout, mergedPatch) : layout;
  const rotationDeg = getPhotoRotationDeg(active);
  const seed = getStarSeed(item?.id ?? 'canvas-photo');
  const isFailed = Boolean(item?.blob && failedBlob === item.blob);

  if (!item || (!objectUrl && !isFailed)) return null;

  const anchorGesture = (baseLayout) => {
    if (pointersRef.current.size === 1) {
      const pt = Array.from(pointersRef.current.values())[0];
      gestureRef.current = {
        mode: 'drag',
        startX: pt.x,
        startY: pt.y,
        startCanvasX: baseLayout.canvasX,
        startCanvasY: baseLayout.canvasY,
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
        startCanvasX: baseLayout.canvasX,
        startCanvasY: baseLayout.canvasY,
        startScale: baseLayout.scale,
        startAngle: baseLayout.angleDeg,
      };
    } else {
      gestureRef.current = null;
    }
  };

  const handlePointerDown = (event) => {
    if (!isArrangeMode) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    event.stopPropagation();
    onSelect?.(item.id);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const current = liveRef.current
      ? applyCanvasPhotoTransform(layout, liveRef.current)
      : layout;
    anchorGesture(current);
  };

  const handlePointerMove = (event) => {
    if (!isArrangeMode) return;

    if (handleGestureRef.current && handleGestureRef.current.pointerId === event.pointerId) {
      event.stopPropagation();
      const hg = handleGestureRef.current;
      let next;
      if (hg.mode === 'resize') {
        const dist = Math.max(
          12,
          Math.hypot(event.clientX - hg.cx, event.clientY - hg.cy),
        );
        next = {
          canvasX: hg.canvasX,
          canvasY: hg.canvasY,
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
        next = {
          canvasX: hg.canvasX,
          canvasY: hg.canvasY,
          scale: hg.startScale,
          angleDeg,
        };
      }

      const normalized = applyCanvasPhotoTransform(layout, next);
      const compact = {
        canvasX: normalized.canvasX,
        canvasY: normalized.canvasY,
        scale: normalized.scale,
        angleDeg: normalized.angleDeg,
      };
      liveRef.current = compact;
      setLivePatch(compact);
      return;
    }

    if (!pointersRef.current.has(event.pointerId)) return;
    event.stopPropagation();
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gestureRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!g || !rect || rect.width <= 0 || rect.height <= 0) return;

    let next;
    if (g.mode === 'pinch' && pointersRef.current.size >= 2) {
      const metrics = getTwoPointerMetrics(pointersRef.current);
      const dxPct = ((metrics.midX - g.startMidX) / rect.width) * 100;
      const dyPct = ((metrics.midY - g.startMidY) / rect.height) * 100;
      const angleDelta = unwrapAngleDelta(metrics.angleDeg - g.startTouchAngle);
      next = {
        canvasX: g.startCanvasX + dxPct,
        canvasY: g.startCanvasY + dyPct,
        scale: g.startScale * (metrics.dist / g.startDist),
        angleDeg: g.startAngle + angleDelta,
      };
    } else {
      const pt = pointersRef.current.get(event.pointerId);
      const dxPct = ((pt.x - g.startX) / rect.width) * 100;
      const dyPct = ((pt.y - g.startY) / rect.height) * 100;
      next = {
        canvasX: g.startCanvasX + dxPct,
        canvasY: g.startCanvasY + dyPct,
        scale: g.startScale,
        angleDeg: g.startAngle,
      };
    }

    const normalized = applyCanvasPhotoTransform(layout, next);
    const compact = {
      canvasX: normalized.canvasX,
      canvasY: normalized.canvasY,
      scale: normalized.scale,
      angleDeg: normalized.angleDeg,
    };
    liveRef.current = compact;
    setLivePatch(compact);
  };

  const handlePointerEnd = (event) => {
    if (handleGestureRef.current && handleGestureRef.current.pointerId === event.pointerId) {
      event.stopPropagation();
      handleGestureRef.current = null;
      const committed = liveRef.current;
      liveRef.current = null;
      setLivePatch(null);
      if (committed && onCommitLayout) {
        onCommitLayout(item.id, applyCanvasPhotoTransform(layout, committed));
      }
      return;
    }

    if (!pointersRef.current.has(event.pointerId)) return;
    event.stopPropagation();
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size > 0) {
      const current = liveRef.current
        ? applyCanvasPhotoTransform(layout, liveRef.current)
        : layout;
      anchorGesture(current);
      return;
    }

    const committed = liveRef.current;
    liveRef.current = null;
    gestureRef.current = null;
    setLivePatch(null);

    if (committed && onCommitLayout) {
      onCommitLayout(item.id, applyCanvasPhotoTransform(layout, committed));
    }
  };

  const startHandleGesture = (event, mode) => {
    event.stopPropagation();
    if (event.button !== undefined && event.button !== 0) return;
    const box = wrapRef.current?.getBoundingClientRect();
    if (!box) return;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const current = liveRef.current
      ? applyCanvasPhotoTransform(layout, liveRef.current)
      : layout;

    handleGestureRef.current = {
      mode,
      pointerId: event.pointerId,
      cx,
      cy,
      canvasX: current.canvasX,
      canvasY: current.canvasY,
      startScale: current.scale,
      startAngle: current.angleDeg,
      startDist: Math.max(12, Math.hypot(event.clientX - cx, event.clientY - cy)),
      startPointerAngle:
        (Math.atan2(event.clientY - cy, event.clientX - cx) * 180) / Math.PI,
    };
    wrapRef.current?.setPointerCapture?.(event.pointerId);
  };

  const handleKeyDown = (event) => {
    if (!isArrangeMode || !onCommitLayout) return;
    let patch = null;
    if (event.key === 'ArrowLeft') patch = { canvasX: layout.canvasX - 2 };
    else if (event.key === 'ArrowRight') patch = { canvasX: layout.canvasX + 2 };
    else if (event.key === 'ArrowUp') patch = { canvasY: layout.canvasY - 2 };
    else if (event.key === 'ArrowDown') patch = { canvasY: layout.canvasY + 2 };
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
      onCommitLayout(item.id, applyCanvasPhotoTransform(layout, patch));
    }
  };

  const wrapClasses = [
    'scrapbook-pad__photo-wrap',
    isArrangeMode ? 'scrapbook-pad__photo-wrap--movable' : '',
    isSelected && isArrangeMode ? 'scrapbook-pad__photo-wrap--selected' : '',
    mergedPatch ? 'scrapbook-pad__photo-wrap--dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isVideo = item?.type === 'video';
  const durationLabel =
    isVideo && typeof item?.meta?.durationMs === 'number'
      ? formatDuration(item.meta.durationMs)
      : null;

  return (
    <div
      ref={wrapRef}
      className={wrapClasses}
      tabIndex={isArrangeMode ? 0 : undefined}
      role={isArrangeMode ? 'group' : undefined}
      aria-label={
        isArrangeMode
          ? isVideo
            ? 'Selected keepsake video'
            : 'Selected keepsake photo'
          : undefined
      }
      style={{
        left: `${active.canvasX}%`,
        top: `${active.canvasY}%`,
        width: `${active.canvasWidthPct}%`,
        '--item-scale': active.scale,
        transform: `translate(-50%, -50%) rotate(${rotationDeg}deg) scale(${active.scale})`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
    >
      <div className="scrapbook-pad__photo-frame">
        <CornerTack
          seed={seed}
          color={tackPrimary}
          className="scrapbook-pad__photo-tack scrapbook-pad__photo-tack--tl"
        />
        {isFailed ? (
          <p className="scrapbook-pad__photo-fallback">
            {isVideo ? 'Video unavailable' : 'Photo unavailable'}
          </p>
        ) : isVideo ? (
          <div className="scrapbook-pad__media-box">
            <video
              className="scrapbook-pad__photo-img"
              src={objectUrl}
              muted
              loop
              autoPlay
              playsInline
              disablePictureInPicture
              onError={() => setFailedBlob(item.blob)}
            />
            {durationLabel ? (
              <span className="scrapbook-pad__duration" aria-hidden="true">
                {durationLabel}
              </span>
            ) : null}
          </div>
        ) : (
          <img
            className="scrapbook-pad__photo-img"
            src={objectUrl}
            alt="Keepsake photo on canvas"
            draggable={false}
            onError={() => setFailedBlob(item.blob)}
          />
        )}
        <CornerTack
          seed={seed + 13}
          color={tackSecondary}
          className="scrapbook-pad__photo-tack scrapbook-pad__photo-tack--br"
        />
      </div>

      {isDesktop && isArrangeMode && isSelected ? (
        <div className="scrapbook-pad__transform-box" aria-hidden="true">
          <div className="scrapbook-pad__rotate-stem" />
          <div
            className="scrapbook-pad__handle scrapbook-pad__handle--rotate"
            onPointerDown={(ev) => startHandleGesture(ev, 'rotate')}
          />
          <div
            className="scrapbook-pad__handle scrapbook-pad__handle--nw"
            onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
          />
          <div
            className="scrapbook-pad__handle scrapbook-pad__handle--ne"
            onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
          />
          <div
            className="scrapbook-pad__handle scrapbook-pad__handle--sw"
            onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
          />
          <div
            className="scrapbook-pad__handle scrapbook-pad__handle--se"
            onPointerDown={(ev) => startHandleGesture(ev, 'resize')}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Reusable unified scrapbook canvas supporting freehand drawing, handmade
 * Rough.js stickers, and (when photo props are supplied) direct touch
 * drag/pinch/twist or desktop Photoshop-style transform boxes.
 */
export function ScrapbookDrawPad({
  strokes = [],
  stickers = [],
  onChange,
  palette,
  backgroundImage = null,
  scrim = null,
  aspectRatio = '4 / 3',
  showSafeZone = false,
  hintText = null,
  ariaLabel = 'Scrapbook drawing and sticker canvas',
  photos = [],
  onUpdatePhotoLayout,
  onRemovePhoto,
  onAddPhotoClick,
  isPreparingPhoto = false,
  tool: controlledTool,
  onToolChange,
  selectedPhotoId: controlledSelectedPhotoId,
  onSelectPhoto,
}) {
  const isDesktop = useIsDesktopPointer();
  const stageRef = useRef(null);
  const svgRef = useRef(null);
  const seqRef = useRef(0);
  const drawPointerIdRef = useRef(null);
  const erasePointerIdRef = useRef(null);
  const workingStrokesRef = useRef([]);
  const erasedBatchRef = useRef([]);
  const stickerGestureRef = useRef(null);
  const liveStickerRef = useRef(null);
  const stagePointersRef = useRef(new Map());
  const stagePinchRef = useRef(null);
  const stageTapRef = useRef(null);
  const livePhotoRef = useRef(null);

  const [internalTool, setInternalTool] = useState('draw');
  const [internalSelectedPhotoId, setInternalSelectedPhotoId] = useState(null);
  const [activeColor, setActiveColor] = useState('threadGold');
  const [penWidth, setPenWidth] = useState(1.8);
  const [draftPoints, setDraftPoints] = useState([]);
  const [eraserCursor, setEraserCursor] = useState(null);
  const [selectedStickerId, setSelectedStickerId] = useState(null);
  const [liveSticker, setLiveSticker] = useState(null);
  const [livePhotoPatch, setLivePhotoPatch] = useState(null);
  const [history, setHistory] = useState([]);

  const tool = controlledTool ?? internalTool;
  const setTool = (next) => {
    if (onToolChange) onToolChange(next);
    else setInternalTool(next);
  };

  const selectedPhotoId =
    controlledSelectedPhotoId !== undefined
      ? controlledSelectedPhotoId
      : internalSelectedPhotoId;
  const setSelectedPhotoId = (next) => {
    if (onSelectPhoto) onSelectPhoto(next);
    else setInternalSelectedPhotoId(next);
  };

  const hasPhotoSupport = Boolean(onUpdatePhotoLayout || onAddPhotoClick);
  const viewBoxW = showSafeZone ? 300 : 360;
  const viewBoxH = showSafeZone ? 420 : 270;

  const safeStrokes = useMemo(() => normalizeScrapbookStrokes(strokes), [strokes]);
  const safeStickers = useMemo(() => normalizeScrapbookStickers(stickers), [stickers]);

  const paletteCloth = palette?.cloth ?? '#031427';
  const paletteClothLight = palette?.clothLight ?? paletteCloth;
  const paletteThread = palette?.thread ?? '#e8e0cf';
  const paletteThreadGold = palette?.threadGold ?? '#d9b26a';
  const paletteThreadSoft = palette?.threadSoft ?? '#a9b0b8';
  const extraSwatches = palette?.extraSwatches;

  const colorMap = useMemo(
    () => ({
      cloth: paletteCloth,
      thread: paletteThread,
      threadGold: paletteThreadGold,
      threadSoft: paletteThreadSoft,
    }),
    [paletteCloth, paletteThread, paletteThreadGold, paletteThreadSoft],
  );

  const visibleGold = useMemo(
    () => ensureVisibleInkColor(paletteThreadGold, paletteCloth, 3.4),
    [paletteCloth, paletteThreadGold],
  );
  const visibleSoft = useMemo(
    () => ensureVisibleInkColor(paletteThreadSoft, paletteCloth, 3.0),
    [paletteCloth, paletteThreadSoft],
  );
  const trayGold = useMemo(
    () => ensureVisibleInkColor(paletteThreadGold, paletteClothLight, 3.6),
    [paletteClothLight, paletteThreadGold],
  );

  const swatches = useMemo(() => {
    const base = [
      {
        id: 'threadGold',
        label: 'Accent ink',
        color: ensureVisibleInkColor(colorMap.threadGold, paletteCloth, 3.0),
      },
      {
        id: 'thread',
        label: 'Main ink',
        color: ensureVisibleInkColor(colorMap.thread, paletteCloth, 3.0),
      },
      {
        id: 'threadSoft',
        label: 'Soft ink',
        color: ensureVisibleInkColor(colorMap.threadSoft, paletteCloth, 3.0),
      },
    ];
    const seen = new Set(base.map((item) => item.color.toLowerCase()));
    const extras = Array.isArray(extraSwatches) ? extraSwatches : [];
    for (const extra of extras) {
      if (!extra || typeof extra.color !== 'string' || !extra.color.trim()) continue;
      const adjusted = ensureVisibleInkColor(extra.color.trim(), paletteCloth, 3.0);
      const lower = adjusted.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      base.push({
        id: extra.color.trim(),
        label: extra.label || 'Thread ink',
        color: adjusted,
      });
    }
    return base;
  }, [colorMap, extraSwatches, paletteCloth]);

  const renderedStrokes = useMemo(() => {
    const generator = rough.generator();
    return safeStrokes.map((stroke) => {
      const seed = getStarSeed(stroke.id);
      const color = resolveScrapbookColor(stroke.color, colorMap, {
        backgroundHex: paletteCloth,
        minContrast: 3.4,
      });
      const pts = stroke.points.map(([x, y]) => [
        roundTo((x / 100) * viewBoxW, 1),
        roundTo((y / 100) * viewBoxH, 1),
      ]);

      if (pts.length === 1) {
        return {
          id: stroke.id,
          color,
          dot: { cx: pts[0][0], cy: pts[0][1], r: Math.max(1.5, stroke.width * 0.72) },
          paths: [],
        };
      }

      const drawable = generator.curve(pts, {
        seed,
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
  }, [colorMap, paletteCloth, safeStrokes, viewBoxH, viewBoxW]);

  const renderedStickers = useMemo(() => {
    const generator = rough.generator();
    return safeStickers.map((sticker) => {
      const live = liveSticker && liveSticker.id === sticker.id ? liveSticker : sticker;
      const color = resolveScrapbookColor(sticker.color, colorMap, {
        backgroundHex: paletteCloth,
        minContrast: 3.4,
      });
      const built = buildStickerRoughPaths(generator, sticker.kind, {
        size: 32 * live.scale,
        color,
        accentColor: visibleGold,
        seed: getStarSeed(sticker.id),
      });
      return {
        ...sticker,
        x: live.x,
        y: live.y,
        scale: live.scale,
        tiltDeg: live.tiltDeg,
        px: roundTo((live.x / 100) * viewBoxW, 1),
        py: roundTo((live.y / 100) * viewBoxH, 1),
        built,
      };
    });
  }, [colorMap, liveSticker, paletteCloth, safeStickers, viewBoxH, viewBoxW, visibleGold]);

  const selectedSticker =
    safeStickers.find((item) => item.id === selectedStickerId) ?? null;
  const selectedPhoto =
    photos.find((item) => item.id === selectedPhotoId) ?? null;

  const clientToPercent = (clientX, clientY) => {
    const el = svgRef.current ?? stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return [
      roundTo(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100), 2),
      roundTo(clamp(((clientY - rect.top) / rect.height) * 100, 0, 100), 2),
    ];
  };

  const getStickerClientCenter = (xPct, yPct) => {
    const el = svgRef.current ?? stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      cx: rect.left + (xPct / 100) * rect.width,
      cy: rect.top + (yPct / 100) * rect.height,
    };
  };

  const emitChange = (nextStrokes, nextStickers) => {
    onChange?.({ strokes: nextStrokes, stickers: nextStickers });
  };

  const commitLiveSticker = () => {
    const live = liveStickerRef.current;
    liveStickerRef.current = null;
    setLiveSticker(null);
    if (!live) return;
    const nextStickers = normalizeScrapbookStickers(
      safeStickers.map((item) =>
        item.id === live.id
          ? {
              ...item,
              x: live.x,
              y: live.y,
              scale: live.scale,
              tiltDeg: live.tiltDeg,
            }
          : item,
      ),
    );
    emitChange(safeStrokes, nextStickers);
  };

  const commitStagePhotoPinch = () => {
    const live = livePhotoRef.current;
    livePhotoRef.current = null;
    setLivePhotoPatch(null);
    if (!live || !onUpdatePhotoLayout) return;
    const target = photos.find((p) => p.id === live.id);
    if (!target) return;
    const layout = normalizePhotoLayout(target.meta?.layout);
    onUpdatePhotoLayout(live.id, applyCanvasPhotoTransform(layout, live.patch));
  };

  const eraseRadiusPct = 4.2;

  const eraseAtPoint = (pt) => {
    const current = workingStrokesRef.current;
    if (!current || current.length === 0) return;

    const kept = [];
    const removed = [];
    for (const stroke of current) {
      if (hitTestStroke(stroke, pt[0], pt[1], eraseRadiusPct)) {
        removed.push(stroke);
      } else {
        kept.push(stroke);
      }
    }

    if (removed.length > 0) {
      workingStrokesRef.current = kept;
      erasedBatchRef.current.push(...removed);
      emitChange(kept, safeStickers);
    }
  };

  const handleStagePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }

    if (tool === 'draw') {
      const pt = clientToPercent(event.clientX, event.clientY);
      if (!pt) return;
      drawPointerIdRef.current = event.pointerId;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDraftPoints([pt]);
      return;
    }

    if (tool === 'erase') {
      const pt = clientToPercent(event.clientX, event.clientY);
      if (!pt) return;
      erasePointerIdRef.current = event.pointerId;
      workingStrokesRef.current = safeStrokes;
      erasedBatchRef.current = [];
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setEraserCursor({
        x: (pt[0] / 100) * viewBoxW,
        y: (pt[1] / 100) * viewBoxH,
      });
      eraseAtPoint(pt);
      return;
    }

    // Track pointers in arrange / stickers mode so 2 fingers anywhere pinch/twist the selected item
    stagePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (stagePointersRef.current.size === 1) {
      stageTapRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      return;
    }

    if (stagePointersRef.current.size >= 2) {
      stageTapRef.current = null;
      const metrics = getTwoPointerMetrics(stagePointersRef.current);
      if (!metrics) return;

      if (selectedSticker && (tool === 'stickers' || tool === 'arrange')) {
        const base =
          liveStickerRef.current?.id === selectedSticker.id
            ? liveStickerRef.current
            : selectedSticker;
        stagePinchRef.current = {
          target: 'sticker',
          id: selectedSticker.id,
          startDist: metrics.dist,
          startTouchAngle: metrics.angleDeg,
          startMidX: metrics.midX,
          startMidY: metrics.midY,
          startX: base.x,
          startY: base.y,
          startScale: base.scale,
          startTilt: base.tiltDeg,
        };
        stickerGestureRef.current = null;
      } else if (selectedPhoto && tool === 'arrange') {
        const baseLayout = normalizePhotoLayout(selectedPhoto.meta?.layout);
        const base =
          livePhotoRef.current?.id === selectedPhoto.id
            ? applyCanvasPhotoTransform(baseLayout, livePhotoRef.current.patch)
            : baseLayout;
        stagePinchRef.current = {
          target: 'photo',
          id: selectedPhoto.id,
          startDist: metrics.dist,
          startTouchAngle: metrics.angleDeg,
          startMidX: metrics.midX,
          startMidY: metrics.midY,
          startCanvasX: base.canvasX,
          startCanvasY: base.canvasY,
          startScale: base.scale,
          startAngle: base.angleDeg,
        };
      }
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  };

  const handleStagePointerMove = (event) => {
    if (drawPointerIdRef.current === event.pointerId) {
      const pt = clientToPercent(event.clientX, event.clientY);
      if (!pt) return;
      setDraftPoints((prev) => {
        if (prev.length === 0) return [pt];
        const last = prev[prev.length - 1];
        const dx = pt[0] - last[0];
        const dy = pt[1] - last[1];
        if (dx * dx + dy * dy < 0.35) return prev;
        return [...prev, pt];
      });
      return;
    }

    if (erasePointerIdRef.current === event.pointerId) {
      const pt = clientToPercent(event.clientX, event.clientY);
      if (!pt) return;
      setEraserCursor({
        x: (pt[0] / 100) * viewBoxW,
        y: (pt[1] / 100) * viewBoxH,
      });
      eraseAtPoint(pt);
      return;
    }

    if (stagePointersRef.current.has(event.pointerId)) {
      stagePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (stageTapRef.current && stageTapRef.current.pointerId === event.pointerId) {
        if (
          Math.hypot(
            event.clientX - stageTapRef.current.x,
            event.clientY - stageTapRef.current.y,
          ) > 6
        ) {
          stageTapRef.current.moved = true;
        }
      }
    }

    // Active 2-finger stage pinch on selected sticker or photo
    if (stagePinchRef.current && stagePointersRef.current.size >= 2) {
      const sp = stagePinchRef.current;
      const metrics = getTwoPointerMetrics(stagePointersRef.current);
      const rect = stageRef.current?.getBoundingClientRect();
      if (!metrics || !rect || rect.width <= 0 || rect.height <= 0) return;

      const dxPct = ((metrics.midX - sp.startMidX) / rect.width) * 100;
      const dyPct = ((metrics.midY - sp.startMidY) / rect.height) * 100;
      const angleDelta = unwrapAngleDelta(metrics.angleDeg - sp.startTouchAngle);

      if (sp.target === 'sticker') {
        const nextLive = {
          id: sp.id,
          x: roundTo(clamp(sp.startX + dxPct, 5, 95), 2),
          y: roundTo(clamp(sp.startY + dyPct, 5, 95), 2),
          scale: roundTo(clamp(sp.startScale * (metrics.dist / sp.startDist), 0.45, 2.4), 2),
          tiltDeg: roundTo(sp.startTilt + angleDelta, 1),
        };
        liveStickerRef.current = nextLive;
        setLiveSticker(nextLive);
      } else if (sp.target === 'photo') {
        const target = photos.find((p) => p.id === sp.id);
        if (!target) return;
        const normalized = applyCanvasPhotoTransform(target.meta?.layout, {
          canvasX: sp.startCanvasX + dxPct,
          canvasY: sp.startCanvasY + dyPct,
          scale: sp.startScale * (metrics.dist / sp.startDist),
          angleDeg: sp.startAngle + angleDelta,
        });
        const patch = {
          canvasX: normalized.canvasX,
          canvasY: normalized.canvasY,
          scale: normalized.scale,
          angleDeg: normalized.angleDeg,
        };
        livePhotoRef.current = { id: sp.id, patch };
        setLivePhotoPatch({ id: sp.id, patch });
      }
      return;
    }

    const sg = stickerGestureRef.current;
    if (!sg || sg.pointerId !== event.pointerId) return;

    if (sg.mode === 'sticker-drag') {
      const pt = clientToPercent(event.clientX, event.clientY);
      if (!pt) return;
      const nextLive = {
        id: sg.id,
        x: roundTo(clamp(pt[0] + sg.offsetX, 5, 95), 2),
        y: roundTo(clamp(pt[1] + sg.offsetY, 5, 95), 2),
        scale: sg.scale,
        tiltDeg: sg.tiltDeg,
      };
      liveStickerRef.current = nextLive;
      setLiveSticker(nextLive);
      return;
    }

    if (sg.mode === 'sticker-resize') {
      const dist = Math.max(
        10,
        Math.hypot(event.clientX - sg.cx, event.clientY - sg.cy),
      );
      const nextLive = {
        id: sg.id,
        x: sg.x,
        y: sg.y,
        scale: roundTo(clamp(sg.startScale * (dist / sg.startDist), 0.45, 2.4), 2),
        tiltDeg: sg.tiltDeg,
      };
      liveStickerRef.current = nextLive;
      setLiveSticker(nextLive);
      return;
    }

    if (sg.mode === 'sticker-rotate') {
      const pointerAngle =
        (Math.atan2(event.clientY - sg.cy, event.clientX - sg.cx) * 180) / Math.PI;
      let tiltDeg = sg.startTilt + unwrapAngleDelta(pointerAngle - sg.startPointerAngle);
      if (event.shiftKey) {
        tiltDeg = Math.round(tiltDeg / 15) * 15;
      }
      const nextLive = {
        id: sg.id,
        x: sg.x,
        y: sg.y,
        scale: sg.scale,
        tiltDeg: roundTo(tiltDeg, 1),
      };
      liveStickerRef.current = nextLive;
      setLiveSticker(nextLive);
    }
  };

  const finalizeDraw = (pointerId) => {
    if (drawPointerIdRef.current !== pointerId) return;
    drawPointerIdRef.current = null;

    setDraftPoints((prev) => {
      if (prev.length > 0) {
        seqRef.current += 1;
        const id = createItemId('st', seqRef.current);
        const simplified = simplifyStrokePoints(prev, 0.55, 120);
        const nextStroke = {
          id,
          points: simplified,
          color: activeColor,
          width: penWidth,
        };
        const nextStrokes = normalizeScrapbookStrokes([...safeStrokes, nextStroke]);
        setHistory((h) => [...h, { kind: 'stroke', id }]);
        emitChange(nextStrokes, safeStickers);
      }
      return [];
    });
  };

  const handleStagePointerUp = (event) => {
    if (drawPointerIdRef.current === event.pointerId) {
      finalizeDraw(event.pointerId);
      return;
    }

    if (erasePointerIdRef.current === event.pointerId) {
      erasePointerIdRef.current = null;
      setEraserCursor(null);
      const removedBatch = erasedBatchRef.current;
      erasedBatchRef.current = [];
      if (removedBatch.length > 0) {
        setHistory((h) => [...h, { kind: 'erase', strokes: removedBatch }]);
      }
      return;
    }

    const wasPinching = Boolean(stagePinchRef.current);
    stagePointersRef.current.delete(event.pointerId);

    if (stagePinchRef.current && stagePointersRef.current.size < 2) {
      const target = stagePinchRef.current.target;
      stagePinchRef.current = null;
      if (target === 'sticker') commitLiveSticker();
      else if (target === 'photo') commitStagePhotoPinch();
      return;
    }

    if (stickerGestureRef.current && stickerGestureRef.current.pointerId === event.pointerId) {
      stickerGestureRef.current = null;
      commitLiveSticker();
      return;
    }

    if (
      !wasPinching &&
      stageTapRef.current &&
      stageTapRef.current.pointerId === event.pointerId
    ) {
      const moved = stageTapRef.current.moved;
      stageTapRef.current = null;
      if (!moved && (tool === 'arrange' || tool === 'stickers')) {
        setSelectedPhotoId(null);
        setSelectedStickerId(null);
      }
    }
  };

  const handleStickerPointerDown = (event, sticker) => {
    if (tool !== 'stickers' && tool !== 'arrange') return;
    event.stopPropagation();
    const pt = clientToPercent(event.clientX, event.clientY);
    if (!pt) return;

    setSelectedPhotoId(null);
    setSelectedStickerId(sticker.id);
    stagePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (stagePointersRef.current.size >= 2) {
      const metrics = getTwoPointerMetrics(stagePointersRef.current);
      if (metrics) {
        const base =
          liveStickerRef.current?.id === sticker.id ? liveStickerRef.current : sticker;
        stagePinchRef.current = {
          target: 'sticker',
          id: sticker.id,
          startDist: metrics.dist,
          startTouchAngle: metrics.angleDeg,
          startMidX: metrics.midX,
          startMidY: metrics.midY,
          startX: base.x,
          startY: base.y,
          startScale: base.scale,
          startTilt: base.tiltDeg,
        };
        stickerGestureRef.current = null;
      }
      svgRef.current?.setPointerCapture?.(event.pointerId);
      return;
    }

    stickerGestureRef.current = {
      mode: 'sticker-drag',
      id: sticker.id,
      pointerId: event.pointerId,
      offsetX: sticker.x - pt[0],
      offsetY: sticker.y - pt[1],
      scale: sticker.scale,
      tiltDeg: sticker.tiltDeg,
    };
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const handleStickerHandlePointerDown = (event, sticker, mode) => {
    event.stopPropagation();
    if (event.button !== undefined && event.button !== 0) return;
    const center = getStickerClientCenter(sticker.x, sticker.y);
    if (!center) return;

    stickerGestureRef.current = {
      mode: mode === 'resize' ? 'sticker-resize' : 'sticker-rotate',
      id: sticker.id,
      pointerId: event.pointerId,
      cx: center.cx,
      cy: center.cy,
      x: sticker.x,
      y: sticker.y,
      scale: sticker.scale,
      tiltDeg: sticker.tiltDeg,
      startScale: sticker.scale,
      startTilt: sticker.tiltDeg,
      startDist: Math.max(
        10,
        Math.hypot(event.clientX - center.cx, event.clientY - center.cy),
      ),
      startPointerAngle:
        (Math.atan2(event.clientY - center.cy, event.clientX - center.cx) * 180) / Math.PI,
    };
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const handleStickerKeyDown = (event, sticker) => {
    let updater = null;
    if (event.key === 'ArrowLeft') updater = (s) => ({ ...s, x: s.x - 2 });
    else if (event.key === 'ArrowRight') updater = (s) => ({ ...s, x: s.x + 2 });
    else if (event.key === 'ArrowUp') updater = (s) => ({ ...s, y: s.y - 2 });
    else if (event.key === 'ArrowDown') updater = (s) => ({ ...s, y: s.y + 2 });
    else if (event.key === '+' || event.key === '=') {
      updater = (s) => ({ ...s, scale: s.scale + 0.1 });
    } else if (event.key === '-' || event.key === '_') {
      updater = (s) => ({ ...s, scale: s.scale - 0.1 });
    } else if (event.key === 'r') updater = (s) => ({ ...s, tiltDeg: s.tiltDeg + 15 });
    else if (event.key === 'R') updater = (s) => ({ ...s, tiltDeg: s.tiltDeg - 15 });
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      uiSounds.playTap();
      setSelectedStickerId(null);
      emitChange(
        safeStrokes,
        safeStickers.filter((item) => item.id !== sticker.id),
      );
      return;
    }

    if (updater) {
      event.preventDefault();
      const nextStickers = normalizeScrapbookStickers(
        safeStickers.map((item) => (item.id === sticker.id ? updater(item) : item)),
      );
      emitChange(safeStrokes, nextStickers);
    }
  };

  const handleStampSticker = (kind) => {
    uiSounds.playTap();
    seqRef.current += 1;
    const id = createItemId('sk', seqRef.current);
    const idx = safeStickers.length;
    const angle = idx * 1.4;
    const radius = Math.min(26, 8 + (idx % 4) * 6);
    const x = showSafeZone
      ? roundTo(clamp(idx % 2 === 0 ? 18 + (idx % 3) * 6 : 82 - (idx % 3) * 6, 10, 90), 2)
      : roundTo(clamp(50 + Math.cos(angle) * radius, 12, 88), 2);
    const y = showSafeZone
      ? roundTo(clamp(16 + ((idx * 17) % 68), 10, 90), 2)
      : roundTo(clamp(50 + Math.sin(angle) * (radius * 0.7), 14, 86), 2);

    const nextSticker = {
      id,
      kind,
      x,
      y,
      scale: 1,
      tiltDeg: ((idx % 5) - 2) * 4,
      color: activeColor,
    };
    const nextStickers = normalizeScrapbookStickers([...safeStickers, nextSticker]);
    setSelectedPhotoId(null);
    setSelectedStickerId(id);
    setHistory((h) => [...h, { kind: 'sticker', id }]);
    emitChange(safeStrokes, nextStickers);
  };

  const handleRemoveSelectedSticker = () => {
    if (!selectedStickerId) return;
    uiSounds.playTap();
    const nextStickers = safeStickers.filter((item) => item.id !== selectedStickerId);
    setSelectedStickerId(null);
    emitChange(safeStrokes, nextStickers);
  };

  const handleUndo = () => {
    uiSounds.playTap();
    if (safeStrokes.length === 0 && safeStickers.length === 0 && history.length === 0) return;

    const last = history[history.length - 1];
    if (last?.kind === 'erase' && Array.isArray(last.strokes) && last.strokes.length > 0) {
      setHistory((h) => h.slice(0, -1));
      const existingIds = new Set(safeStrokes.map((s) => s.id));
      const toRestore = last.strokes.filter((s) => s && !existingIds.has(s.id));
      emitChange(
        normalizeScrapbookStrokes([...safeStrokes, ...toRestore]),
        safeStickers,
      );
      return;
    }
    if (last?.kind === 'stroke' && safeStrokes.some((s) => s.id === last.id)) {
      setHistory((h) => h.slice(0, -1));
      emitChange(
        safeStrokes.filter((s) => s.id !== last.id),
        safeStickers,
      );
      return;
    }
    if (last?.kind === 'sticker' && safeStickers.some((s) => s.id === last.id)) {
      setHistory((h) => h.slice(0, -1));
      if (selectedStickerId === last.id) setSelectedStickerId(null);
      emitChange(
        safeStrokes,
        safeStickers.filter((s) => s.id !== last.id),
      );
      return;
    }

    if (tool === 'stickers' && safeStickers.length > 0) {
      const removed = safeStickers[safeStickers.length - 1];
      if (selectedStickerId === removed.id) setSelectedStickerId(null);
      emitChange(safeStrokes, safeStickers.slice(0, -1));
    } else if (safeStrokes.length > 0) {
      emitChange(safeStrokes.slice(0, -1), safeStickers);
    } else if (safeStickers.length > 0) {
      const removed = safeStickers[safeStickers.length - 1];
      if (selectedStickerId === removed.id) setSelectedStickerId(null);
      emitChange(safeStrokes, safeStickers.slice(0, -1));
    }
  };

  const handleClear = () => {
    uiSounds.playTap();
    setSelectedStickerId(null);
    setHistory([]);
    emitChange([], []);
  };

  const draftColor = resolveScrapbookColor(activeColor, colorMap, {
    backgroundHex: paletteCloth,
    minContrast: 3.4,
  });
  const trayStickerColor = ensureVisibleInkColor(draftColor, paletteClothLight, 3.6);
  const draftPolyline = draftPoints
    .map(
      ([x, y]) =>
        `${roundTo((x / 100) * viewBoxW, 1)},${roundTo((y / 100) * viewBoxH, 1)}`,
    )
    .join(' ');
  const isDrawingEmpty = safeStrokes.length === 0 && safeStickers.length === 0;
  const canDragStickers = tool === 'stickers' || tool === 'arrange';
  const transformHint = isDesktop
    ? 'Drag to move · drag corners to resize · drag top handle to rotate'
    : 'Drag to move · pinch & twist with two fingers';

  return (
    <div className="scrapbook-pad">
      <div className="scrapbook-pad__toolbar" role="toolbar" aria-label="Canvas tools">
        <div className="scrapbook-pad__tool-group" role="group" aria-label="Modes">
          {hasPhotoSupport ? (
            <button
              type="button"
              className={
                tool === 'arrange'
                  ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                  : 'scrapbook-pad__icon-btn'
              }
              aria-pressed={tool === 'arrange'}
              aria-label="Arrange photos, videos, and stickers"
              title="Arrange"
              onClick={() => {
                uiSounds.playTap();
                setTool('arrange');
                setSelectedStickerId(null);
              }}
            >
              <MoveIcon />
            </button>
          ) : null}
          <button
            type="button"
            className={
              tool === 'draw'
                ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                : 'scrapbook-pad__icon-btn'
            }
            aria-pressed={tool === 'draw'}
            aria-label="Brush"
            title="Brush"
            onClick={() => {
              uiSounds.playTap();
              setTool('draw');
              setSelectedStickerId(null);
              setSelectedPhotoId(null);
            }}
          >
            <BrushIcon />
          </button>
          <button
            type="button"
            className={
              tool === 'erase'
                ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                : 'scrapbook-pad__icon-btn'
            }
            aria-pressed={tool === 'erase'}
            aria-label="Eraser"
            title="Eraser"
            onClick={() => {
              uiSounds.playTap();
              setTool('erase');
              setSelectedStickerId(null);
              setSelectedPhotoId(null);
            }}
          >
            <EraserIcon />
          </button>
          <button
            type="button"
            className={
              tool === 'stickers'
                ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                : 'scrapbook-pad__icon-btn'
            }
            aria-pressed={tool === 'stickers'}
            aria-label="Stickers"
            title="Stickers"
            onClick={() => {
              uiSounds.playTap();
              setTool('stickers');
              setSelectedPhotoId(null);
            }}
          >
            <StickerIcon />
          </button>
        </div>

        <div className="scrapbook-pad__right-tools">
          {tool === 'draw' ? (
            <div className="scrapbook-pad__tool-group" role="group" aria-label="Brush size">
              <button
                type="button"
                className={
                  penWidth <= 2
                    ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                    : 'scrapbook-pad__icon-btn'
                }
                aria-pressed={penWidth <= 2}
                aria-label="Fine brush"
                title="Fine"
                onClick={() => setPenWidth(1.6)}
              >
                <BrushSizeIcon bold={false} />
              </button>
              <button
                type="button"
                className={
                  penWidth > 2
                    ? 'scrapbook-pad__icon-btn scrapbook-pad__icon-btn--active'
                    : 'scrapbook-pad__icon-btn'
                }
                aria-pressed={penWidth > 2}
                aria-label="Bold brush"
                title="Bold"
                onClick={() => setPenWidth(2.8)}
              >
                <BrushSizeIcon bold />
              </button>
            </div>
          ) : null}

          {onAddPhotoClick ? (
            <button
              type="button"
              className="scrapbook-pad__icon-btn scrapbook-pad__icon-btn--media"
              disabled={isPreparingPhoto}
              aria-label="Add photo or short video (max 5 seconds)"
              title="Add media (photo or max 5s video)"
              onClick={() => {
                uiSounds.playTap();
                onAddPhotoClick();
              }}
            >
              {isPreparingPhoto ? <span className="scrapbook-pad__spinner" aria-hidden="true" /> : <AddMediaIcon />}
            </button>
          ) : null}
        </div>
      </div>

      {tool === 'draw' || tool === 'stickers' ? (
        <div className="scrapbook-pad__swatches" role="radiogroup" aria-label="Ink colour">
          {swatches.map((swatch) => {
            const active = activeColor === swatch.id;
            return (
              <button
                key={swatch.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={swatch.label}
                className={
                  active
                    ? 'scrapbook-pad__swatch scrapbook-pad__swatch--active'
                    : 'scrapbook-pad__swatch'
                }
                onClick={() => {
                  uiSounds.playTap();
                  setActiveColor(swatch.id);
                }}
              >
                <span
                  className="scrapbook-pad__swatch-dot"
                  style={{ backgroundColor: swatch.color }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        ref={stageRef}
        className={`scrapbook-pad__stage scrapbook-pad__stage--${tool}`}
        style={{
          aspectRatio,
          backgroundColor: paletteCloth,
        }}
        onPointerDown={tool === 'arrange' ? handleStagePointerDown : undefined}
        onPointerMove={tool === 'arrange' ? handleStagePointerMove : undefined}
        onPointerUp={tool === 'arrange' ? handleStagePointerUp : undefined}
        onPointerCancel={tool === 'arrange' ? handleStagePointerUp : undefined}
      >
        {backgroundImage ? (
          <div
            className="scrapbook-pad__bg-img"
            style={{ backgroundImage: `url("${backgroundImage}")` }}
            aria-hidden="true"
          />
        ) : null}
        {scrim ? (
          <div
            className="scrapbook-pad__bg-scrim"
            style={{ backgroundColor: scrim }}
            aria-hidden="true"
          />
        ) : null}

        {photos.length > 0 ? (
          <div
            className={
              tool === 'arrange'
                ? 'scrapbook-pad__photos-layer scrapbook-pad__photos-layer--active'
                : 'scrapbook-pad__photos-layer'
            }
          >
            {photos.map((photo) => (
              <InteractiveCanvasPhoto
                key={photo.id}
                item={photo}
                stageRef={stageRef}
                isArrangeMode={tool === 'arrange'}
                isSelected={photo.id === selectedPhotoId}
                isDesktop={isDesktop}
                externalLivePatch={
                  livePhotoPatch?.id === photo.id ? livePhotoPatch.patch : null
                }
                tackPrimary={visibleGold}
                tackSecondary={visibleSoft}
                onSelect={(id) => {
                  setSelectedStickerId(null);
                  setSelectedPhotoId(id);
                }}
                onCommitLayout={onUpdatePhotoLayout}
                onRemove={onRemovePhoto}
              />
            ))}
          </div>
        ) : null}

        <svg
          ref={svgRef}
          className={
            tool === 'arrange'
              ? 'scrapbook-pad__svg scrapbook-pad__svg--pass'
              : 'scrapbook-pad__svg'
          }
          viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
          role="application"
          aria-label={ariaLabel}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
        >
          {showSafeZone ? (
            <rect
              x={viewBoxW * 0.16}
              y={viewBoxH * 0.14}
              width={viewBoxW * 0.68}
              height={viewBoxH * 0.7}
              rx="10"
              className="scrapbook-pad__safe-zone"
              stroke={visibleSoft}
              strokeWidth="1"
              strokeDasharray="4 5"
              fill="none"
            />
          ) : null}

          {renderedStrokes.map((stroke) => (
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
                  key={`p-${i}`}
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

          {draftPoints.length === 1 ? (
            <circle
              cx={(draftPoints[0][0] / 100) * viewBoxW}
              cy={(draftPoints[0][1] / 100) * viewBoxH}
              r={Math.max(1.5, penWidth * 0.75)}
              fill={draftColor}
            />
          ) : draftPoints.length > 1 ? (
            <polyline
              points={draftPolyline}
              fill="none"
              stroke={draftColor}
              strokeWidth={penWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {tool === 'erase' && eraserCursor ? (
            <circle
              cx={eraserCursor.x}
              cy={eraserCursor.y}
              r={(eraseRadiusPct / 100) * Math.min(viewBoxW, viewBoxH)}
              fill="none"
              stroke={visibleGold}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              pointerEvents="none"
            />
          ) : null}

          {renderedStickers.map((sticker) => {
            const isSelected = sticker.id === selectedStickerId;
            const half = Math.max(18, 18 * sticker.scale + 4);
            const corners = [
              [-half, -half, 'nwse-resize'],
              [half, -half, 'nesw-resize'],
              [-half, half, 'nesw-resize'],
              [half, half, 'nwse-resize'],
            ];

            return (
              <g
                key={sticker.id}
                transform={`translate(${sticker.px} ${sticker.py}) rotate(${sticker.tiltDeg})`}
                tabIndex={canDragStickers ? 0 : undefined}
                aria-label={canDragStickers ? `${sticker.kind} sticker` : undefined}
                className={
                  canDragStickers
                    ? 'scrapbook-pad__sticker scrapbook-pad__sticker--movable'
                    : 'scrapbook-pad__sticker'
                }
                onPointerDown={(ev) => handleStickerPointerDown(ev, sticker)}
                onKeyDown={canDragStickers ? (ev) => handleStickerKeyDown(ev, sticker) : undefined}
              >
                <circle cx="0" cy="0" r={Math.max(20, half)} fill="transparent" />
                {sticker.built.paths.map((info, i) => (
                  <path
                    key={`sp-${i}`}
                    d={info.d}
                    stroke={info.stroke}
                    strokeWidth={info.strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill={info.fill}
                  />
                ))}
                {sticker.built.dots.map((dot, i) => (
                  <circle key={`sd-${i}`} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.fill} />
                ))}

                {isSelected && canDragStickers && isDesktop ? (
                  <g className="scrapbook-pad__svg-transform">
                    <rect
                      x={-half}
                      y={-half}
                      width={half * 2}
                      height={half * 2}
                      fill="none"
                      stroke={visibleGold}
                      strokeWidth="1.25"
                      className="scrapbook-pad__svg-box"
                    />
                    <line
                      x1="0"
                      y1={-half}
                      x2="0"
                      y2={-half - 20}
                      stroke={visibleGold}
                      strokeWidth="1.25"
                      className="scrapbook-pad__svg-box"
                    />
                    <g
                      transform={`translate(0 ${-half - 20})`}
                      className="scrapbook-pad__svg-handle scrapbook-pad__svg-handle--rotate"
                      onPointerDown={(ev) =>
                        handleStickerHandlePointerDown(ev, sticker, 'rotate')
                      }
                    >
                      <circle cx="0" cy="0" r="12" fill="transparent" />
                      <circle
                        cx="0"
                        cy="0"
                        r="4.5"
                        fill={paletteCloth}
                        stroke={visibleGold}
                        strokeWidth="1.6"
                      />
                    </g>
                    {corners.map(([cx, cy, cursor], cIdx) => (
                      <g
                        key={`c-${cIdx}`}
                        transform={`translate(${cx} ${cy})`}
                        style={{ cursor }}
                        className="scrapbook-pad__svg-handle"
                        onPointerDown={(ev) =>
                          handleStickerHandlePointerDown(ev, sticker, 'resize')
                        }
                      >
                        <rect x="-9" y="-9" width="18" height="18" fill="transparent" />
                        <rect
                          x="-3.5"
                          y="-3.5"
                          width="7"
                          height="7"
                          rx="1"
                          fill={paletteCloth}
                          stroke={visibleGold}
                          strokeWidth="1.5"
                        />
                      </g>
                    ))}
                  </g>
                ) : isSelected && canDragStickers ? (
                  <circle
                    cx="0"
                    cy="0"
                    r={half}
                    fill="none"
                    stroke={visibleGold}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {tool === 'stickers' ? (
        <div className="scrapbook-pad__sticker-area">
          <div className="scrapbook-pad__tray" role="group" aria-label="Handmade stickers">
            {STICKER_LIBRARY.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className="scrapbook-pad__sticker-btn"
                style={{ backgroundColor: paletteClothLight }}
                aria-label={`Add ${item.label} sticker`}
                title={item.label}
                onClick={() => handleStampSticker(item.id)}
              >
                <MiniStickerPreview
                  kind={item.id}
                  color={trayStickerColor}
                  accentColor={trayGold}
                  seed={17 + idx * 11}
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="scrapbook-pad__footer">
        <p className="scrapbook-pad__hint">
          {tool === 'erase'
            ? safeStrokes.length > 0
              ? 'Drag over a line to erase.'
              : 'Draw something first to erase.'
            : tool === 'arrange' && (selectedPhoto || selectedSticker)
              ? transformHint
              : tool === 'arrange' && photos.length > 0
                ? isDesktop
                  ? 'Click media or stickers to transform.'
                  : 'Tap media or stickers to pinch & twist.'
                : tool === 'stickers' && selectedSticker
                  ? transformHint
                  : tool === 'stickers'
                    ? 'Tap a sticker to stamp it.'
                    : hintText ?? ''}
        </p>

        <div className="scrapbook-pad__footer-actions">
          {tool === 'arrange' && selectedPhoto && onRemovePhoto ? (
            <>
              <button
                type="button"
                className="scrapbook-pad__remove-btn"
                aria-label={
                  selectedPhoto.type === 'video' ? 'Remove selected video' : 'Remove selected photo'
                }
                title={selectedPhoto.type === 'video' ? 'Remove video' : 'Remove photo'}
                onClick={() => {
                  uiSounds.playTap();
                  onRemovePhoto(selectedPhoto.id);
                  setSelectedPhotoId(null);
                }}
              >
                <TrashIcon size={15} />
                <span>{selectedPhoto.type === 'video' ? 'Remove video' : 'Remove photo'}</span>
              </button>
              <span className="scrapbook-pad__footer-divider" aria-hidden="true" />
            </>
          ) : selectedSticker && canDragStickers ? (
            <>
              <button
                type="button"
                className="scrapbook-pad__remove-btn"
                aria-label="Remove selected sticker"
                title="Remove sticker"
                onClick={handleRemoveSelectedSticker}
              >
                <TrashIcon size={15} />
                <span>Remove sticker</span>
              </button>
              <span className="scrapbook-pad__footer-divider" aria-hidden="true" />
            </>
          ) : null}

          <button
            type="button"
            className="scrapbook-pad__icon-btn scrapbook-pad__icon-btn--quiet"
            disabled={isDrawingEmpty && history.length === 0}
            aria-label="Undo"
            title="Undo"
            onClick={handleUndo}
          >
            <UndoIcon />
          </button>

          <button
            type="button"
            className="scrapbook-pad__text-btn"
            disabled={isDrawingEmpty}
            aria-label={hasPhotoSupport ? 'Clear all drawings and stickers' : 'Clear canvas'}
            title={hasPhotoSupport ? 'Clear all drawings and stickers' : 'Clear canvas'}
            onClick={handleClear}
          >
            Clear canvas
          </button>
        </div>
      </div>
    </div>
  );
}
