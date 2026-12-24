import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { useTheme } from '../themes/useTheme.js';
import './RoughPatch.css';

function seededSigned(seed, offset) {
  const value = Math.sin(seed * 12.9898 + offset * 78.233) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/**
 * Generates a 14-point organic brush-dab / watercolor silhouette around the
 * center: wider through the middle with softly irregular, tapered ends and
 * hand-daubed upper and lower lobes.
 */
function buildOrganicWashPoints(width, height, seed, wobble, expandX = 0, expandY = 0) {
  const cx = width / 2;
  const cy = height / 2;
  const rx = width * 0.49 + expandX;
  const ry = height * 0.46 + expandY;
  const count = 14;
  const points = [];

  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const taper = 0.78 + 0.22 * (1 - Math.pow(Math.abs(cosT), 1.7));
    const lobe = 1 + 0.08 * Math.sin(theta * 3 + (seed % 7));
    const dx = seededSigned(seed, i * 2 + 1) * wobble;
    const dy = seededSigned(seed, i * 2 + 2) * wobble * 0.85;

    points.push([
      cx + cosT * rx * lobe + dx,
      cy + sinT * ry * taper * lobe + dy,
    ]);
  }

  return points;
}

/**
 * Generates a 16-point jagged/sketchy brush-stroke polygon with tapered ends
 * for Rough.js brush-stroke edge feathering.
 */
function buildBrushStrokePolygon(width, height, seed, wobble) {
  const cx = width / 2;
  const cy = height / 2;
  const rx = width * 0.54;
  const ry = height * 0.48;
  const count = 16;
  const points = [];

  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const taper = 0.65 + 0.35 * (1 - Math.abs(cosT));
    const dx = seededSigned(seed + 41, i * 2 + 1) * wobble * 1.45;
    const dy = seededSigned(seed + 41, i * 2 + 2) * wobble * 1.25;

    points.push([
      cx + cosT * rx + dx,
      cy + sinT * ry * taper + dy,
    ]);
  }

  return points;
}

/**
 * Converts a closed ring of points into a smooth organic SVG path using
 * quadratic Bezier midpoint interpolation so there are no sharp 90° corners.
 */
function buildClosedCurvePath(points) {
  if (!points.length) return '';
  const n = points.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  const start = mid(points[n - 1], points[0]);
  const segments = [`M ${start[0].toFixed(2)} ${start[1].toFixed(2)}`];

  for (let i = 0; i < n; i += 1) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    const nextMid = mid(curr, next);
    segments.push(
      `Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${nextMid[0].toFixed(2)} ${nextMid[1].toFixed(2)}`,
    );
  }

  segments.push('Z');
  return segments.join(' ');
}

/**
 * Theme-driven patch backdrop behind handwritten prompts, buttons, and inline
 * notes. Defaults to a borderless watercolor-like Rough.js wash, and supports
 * optional theme-supplied patch artwork with safe procedural fallback.
 */
export function RoughPatch({
  seed = 17,
  tone = 'gold',
  className = '',
  children,
}) {
  const { theme } = useTheme();
  const containerRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ width: 204, height: 58 });
  const [loadedImageUrl, setLoadedImageUrl] = useState(null);

  const { colors, craft } = theme;
  const patchSpec = craft.patch;
  const patchImage = patchSpec.image;

  useEffect(() => {
    if (!patchImage) return undefined;

    let active = true;
    const probe = new Image();
    probe.onload = () => {
      if (active) setLoadedImageUrl(patchImage);
    };
    probe.onerror = () => {
      if (active) setLoadedImageUrl(null);
    };
    probe.src = patchImage;

    return () => {
      active = false;
    };
  }, [patchImage]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(48, Math.round(entry.contentRect.width));
      const nextHeight = Math.max(44, Math.round(entry.contentRect.height));
      setBoxSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const showImage = Boolean(patchImage && loadedImageUrl === patchImage);
  const fillColor =
    tone === 'gold' && patchSpec.actionFill
      ? patchSpec.actionFill
      : (colors[patchSpec.fillToken] ?? colors.clothLight);
  const accentColor = colors[patchSpec.accentToken] ?? colors.threadGold;
  const brushStyle = patchSpec.brushStyle ?? 'zigzag';
  const washOpacity = patchSpec.washOpacity ?? 0.92;
  const bleedOpacity = patchSpec.bleedOpacity ?? 0.48;
  const brushOpacity = patchSpec.brushOpacity ?? 0.62;
  const whisperOpacity = patchSpec.whisperOpacity ?? 0.09;

  const { bleedPaths, brushPaths, corePaths, whisperPaths } = useMemo(() => {
    const { width, height } = boxSize;
    const baseWobble =
      tone === 'muted'
        ? (patchSpec.organicWobble ?? 7) * 0.72
        : (patchSpec.organicWobble ?? 7);

    const bleedPath = buildClosedCurvePath(
      buildOrganicWashPoints(width, height, seed + 3, baseWobble * 1.15, 7, 3),
    );
    const corePath = buildClosedCurvePath(
      buildOrganicWashPoints(width, height, seed + 11, baseWobble * 0.8, 0, -1),
    );
    const brushPoly = buildBrushStrokePolygon(width, height, seed + 19, baseWobble);

    const generator = rough.generator();

    const bleedDrawable = generator.path(bleedPath, {
      seed: seed + 3,
      roughness: 1.6,
      bowing: 1.3,
      stroke: 'none',
      fill: fillColor,
      fillStyle: 'solid',
      disableMultiStroke: true,
    });

    const brushDrawable = generator.polygon(brushPoly, {
      seed: seed + 19,
      roughness: patchSpec.roughness ?? 2.3,
      bowing: patchSpec.bowing ?? 1.8,
      stroke: 'none',
      fill: fillColor,
      fillStyle: brushStyle,
      hachureGap: 4.5,
      hachureAngle: -12,
      fillWeight: 2.6,
    });

    const coreDrawable = generator.path(corePath, {
      seed: seed + 11,
      roughness: 1.2,
      bowing: 1.0,
      stroke: 'none',
      fill: fillColor,
      fillStyle: 'solid',
      disableMultiStroke: true,
    });

    const whisper =
      tone === 'gold' && whisperOpacity > 0
        ? generator
            .toPaths(
              generator.polygon(
                buildBrushStrokePolygon(
                  width * 0.9,
                  height * 0.82,
                  seed + 29,
                  baseWobble * 0.6,
                ),
                {
                  seed: seed + 29,
                  roughness: 2.0,
                  bowing: 1.5,
                  stroke: 'none',
                  fill: accentColor,
                  fillStyle: 'hachure',
                  hachureGap: 6.5,
                  hachureAngle: -16,
                  fillWeight: 1.4,
                },
              ),
            )
            .filter((p) => !p.fill || p.fill === 'none' || p.stroke !== 'none')
        : [];

    return {
      bleedPaths: generator.toPaths(bleedDrawable).filter((p) => p.fill && p.fill !== 'none'),
      brushPaths: generator
        .toPaths(brushDrawable)
        .filter((p) => !p.fill || p.fill === 'none' || p.stroke !== 'none'),
      corePaths: generator.toPaths(coreDrawable).filter((p) => p.fill && p.fill !== 'none'),
      whisperPaths: whisper,
    };
  }, [
    accentColor,
    boxSize,
    brushStyle,
    fillColor,
    patchSpec.bowing,
    patchSpec.organicWobble,
    patchSpec.roughness,
    seed,
    tone,
    whisperOpacity,
  ]);

  return (
    <div ref={containerRef} className={`rough-patch ${className}`.trim()}>
      {showImage ? (
        <img
          className="rough-patch__image"
          src={patchImage}
          alt=""
          aria-hidden="true"
        />
      ) : (
        <svg
          className="rough-patch__svg"
          width={boxSize.width}
          height={boxSize.height}
          viewBox={`0 0 ${boxSize.width} ${boxSize.height}`}
          aria-hidden="true"
          focusable="false"
        >
          {bleedPaths.map((info, i) => (
            <path
              key={`bleed-${i}`}
              d={info.d}
              fill={info.fill}
              stroke="none"
              opacity={bleedOpacity}
            />
          ))}
          {brushPaths.map((info, i) => (
            <path
              key={`brush-${i}`}
              d={info.d}
              fill="none"
              stroke={fillColor}
              strokeWidth={info.strokeWidth || 2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={brushOpacity}
            />
          ))}
          {corePaths.map((info, i) => (
            <path
              key={`core-${i}`}
              d={info.d}
              fill={info.fill}
              stroke="none"
              opacity={washOpacity}
            />
          ))}
          {whisperPaths.map((info, i) => (
            <path
              key={`whisper-${i}`}
              d={info.d}
              fill="none"
              stroke={accentColor}
              strokeWidth={info.strokeWidth || 1.4}
              strokeLinecap="round"
              opacity={whisperOpacity}
            />
          ))}
        </svg>
      )}
      <div className="rough-patch__content">{children}</div>
    </div>
  );
}
