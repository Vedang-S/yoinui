import { useLayoutEffect, useMemo, useRef } from 'react';
import rough from 'roughjs';
import { resolveThreadColor } from '../themes/themeSchema.js';
import { useTheme } from '../themes/useTheme.js';
import './StitchedStar.css';

const VIEWBOX_SIZE = 68;

function seededNoise(seed, index) {
  const value = Math.sin(seed * 91.3458 + index * 47.153) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/**
 * Computes hand-placed star polygon vertices around center with deterministic
 * rotation and slight per-arm irregularity so each stitched star feels organic.
 */
function buildStarVertices(pointsCount, innerRatio, jitter, seed) {
  const cx = VIEWBOX_SIZE / 2;
  const cy = VIEWBOX_SIZE / 2;
  const outerRadius = 21;
  const innerRadius = outerRadius * innerRatio;

  const tilt = (((seed % 240) / 240) - 0.5) * 0.44;
  const startAngle = -Math.PI / 2 + tilt;
  const step = Math.PI / pointsCount;

  const vertices = [];
  for (let i = 0; i < pointsCount * 2; i += 1) {
    const baseRadius = i % 2 === 0 ? outerRadius : innerRadius;
    const radiusScale = 1 + seededNoise(seed, i * 2) * jitter;
    const angleShift = seededNoise(seed, i * 2 + 1) * (jitter * 0.45);
    const radius = baseRadius * radiusScale;
    const angle = startAngle + i * step + angleShift;
    vertices.push([
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
    ]);
  }
  return vertices;
}

/**
 * Splits a Rough.js OpSet on every `'move'` operation so individual fill needle
 * passes and outline strokes can be animated sequentially like hand stitching.
 */
function splitOpSetToPaths(generator, opSet) {
  if (!opSet?.ops?.length) return [];
  const chunks = [];
  let current = [];

  for (const op of opSet.ops) {
    if (op.op === 'move' && current.length > 0) {
      chunks.push(current);
      current = [op];
    } else {
      current.push(op);
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks
    .map((ops) => generator.opsToPath({ ...opSet, ops }))
    .filter(Boolean);
}

export function StitchedStar({
  seed,
  variant = 'today-empty',
  threadId,
  size = 58,
  dayLabel,
  labelAnchor = 'bottom',
  animateStitch = false,
  animateUnstitch = false,
  stitchDelayMs = 0,
  interactive = true,
  label,
  onPress,
  style,
}) {
  const { theme } = useTheme();
  const { dayShape, colors } = theme;
  const svgRef = useRef(null);
  const guideGroupRef = useRef(null);
  const outlineGroupRef = useRef(null);
  const fillGroupRef = useRef(null);

  const styleSpec =
    variant === 'favourite'
      ? dayShape.favourite
      : variant === 'saved'
        ? dayShape.saved
        : dayShape.emptyToday;

  const customThreadColor =
    variant === 'saved' && threadId ? resolveThreadColor(theme, threadId) : null;

  const strokeColor =
    customThreadColor ?? (colors[styleSpec.strokeToken] ?? colors.threadGold);
  const fillColor =
    styleSpec.fill !== 'none'
      ? (customThreadColor ?? (colors[styleSpec.fillToken] ?? strokeColor))
      : undefined;
  const strokeWidth = styleSpec.strokeWidth ?? 1.75;
  const dashArray = styleSpec.dashArray ?? undefined;
  const jitter = dayShape.jitter ?? 0.14;
  const guideColor = colors[dayShape.emptyToday?.strokeToken] ?? colors.threadGold;
  const guideWidth = dayShape.emptyToday?.strokeWidth ?? 1.75;
  const guideDash = dayShape.emptyToday?.dashArray ?? '5 4';

  const needsGuide = (animateStitch || animateUnstitch) && variant === 'saved';

  const { outlinePaths, fillSketchPaths, solidFillPaths, guidePaths } = useMemo(() => {
    const generator = rough.generator();
    const vertices = buildStarVertices(
      dayShape.points ?? 5,
      dayShape.innerRatio ?? 0.43,
      jitter,
      seed,
    );
    const drawable = generator.polygon(vertices, {
      ...dayShape.rough,
      seed,
      stroke: strokeColor,
      strokeWidth,
      fill: fillColor,
      fillStyle: styleSpec.fillStyle,
      hachureGap: 4.5,
      fillWeight: 1.15,
    });

    const outlines = [];
    const sketches = [];
    const solids = [];

    for (const set of drawable.sets ?? []) {
      if (set.type === 'path') {
        outlines.push(...splitOpSetToPaths(generator, set));
      } else if (set.type === 'fillSketch') {
        sketches.push(...splitOpSetToPaths(generator, set));
      } else if (set.type === 'fillPath') {
        const d = generator.opsToPath(set);
        if (d) solids.push(d);
      }
    }

    const guides = needsGuide
      ? generator.toPaths(
          generator.polygon(vertices, {
            ...dayShape.rough,
            seed,
            stroke: guideColor,
            strokeWidth: guideWidth,
          }),
        )
      : [];

    return {
      outlinePaths: outlines,
      fillSketchPaths: sketches,
      solidFillPaths: solids,
      guidePaths: guides,
    };
  }, [
    dayShape.innerRatio,
    dayShape.points,
    dayShape.rough,
    fillColor,
    guideColor,
    guideWidth,
    jitter,
    needsGuide,
    seed,
    strokeColor,
    strokeWidth,
    styleSpec.fillStyle,
  ]);

  useLayoutEffect(() => {
    if ((!animateStitch && !animateUnstitch) || variant !== 'saved') return undefined;
    const svg = svgRef.current;
    if (!svg) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return undefined;

    const outlineEls = outlineGroupRef.current
      ? Array.from(outlineGroupRef.current.querySelectorAll('path'))
      : [];
    const fillEls = fillGroupRef.current
      ? Array.from(fillGroupRef.current.querySelectorAll('path'))
      : [];
    const guideEl = guideGroupRef.current;

    const allAnimated = [...outlineEls, ...fillEls];
    if (allAnimated.length === 0) return undefined;

    const activeAnimations = [];

    if (animateUnstitch) {
      for (const pathEl of allAnimated) {
        if (typeof pathEl.getTotalLength !== 'function') continue;
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length)) continue;
        pathEl.style.strokeDasharray = `${length}`;
        pathEl.style.strokeDashoffset = '0';
      }

      const reverseFills = [...fillEls].reverse();
      const fillStartMs = 120;
      const fillWindowMs = 220;
      const fillStepDelay =
        reverseFills.length > 1 ? fillWindowMs / (reverseFills.length - 1) : 0;

      reverseFills.forEach((pathEl, idx) => {
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length) || typeof pathEl.animate !== 'function') {
          return;
        }
        const anim = pathEl.animate(
          [{ strokeDashoffset: 0 }, { strokeDashoffset: length }],
          {
            duration: 160,
            delay: Math.round(fillStartMs + idx * fillStepDelay),
            easing: 'cubic-bezier(0.28, 0.1, 0.25, 1)',
            fill: 'forwards',
          },
        );
        activeAnimations.push(anim);
      });

      const reverseOutlines = [...outlineEls].reverse();
      const outlineStartMs = 340;
      const outlineWindowMs = 260;
      const outlineStepDelay =
        reverseOutlines.length > 1 ? outlineWindowMs / (reverseOutlines.length - 1) : 0;

      reverseOutlines.forEach((pathEl, idx) => {
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length) || typeof pathEl.animate !== 'function') {
          return;
        }
        const anim = pathEl.animate(
          [{ strokeDashoffset: 0 }, { strokeDashoffset: length }],
          {
            duration: 280,
            delay: Math.round(outlineStartMs + idx * outlineStepDelay),
            easing: 'cubic-bezier(0.36, 0.08, 0.28, 1)',
            fill: 'forwards',
          },
        );
        activeAnimations.push(anim);
      });

      if (guideEl) {
        guideEl.style.opacity = '0';
        if (typeof guideEl.animate === 'function') {
          const guideAnim = guideEl.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 480,
            delay: 360,
            easing: 'ease-out',
            fill: 'both',
          });
          activeAnimations.push(guideAnim);
        }
      }
    } else if (animateStitch) {
      // Immediately hide all strokes before the initial beat so nothing flashes drawn
      for (const pathEl of allAnimated) {
        if (typeof pathEl.getTotalLength !== 'function') continue;
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length)) continue;
        pathEl.style.strokeDasharray = `${length}`;
        pathEl.style.strokeDashoffset = `${length}`;
      }

      const initialBeatMs = 150 + Math.max(0, stitchDelayMs);
      const outlineDurationMs = 360;
      const outlineWindowMs = 160;
      const outlineStepDelay =
        outlineEls.length > 1 ? outlineWindowMs / (outlineEls.length - 1) : 0;

      outlineEls.forEach((pathEl, idx) => {
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length) || typeof pathEl.animate !== 'function') {
          pathEl.style.strokeDasharray = '';
          pathEl.style.strokeDashoffset = '';
          return;
        }
        const anim = pathEl.animate(
          [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
          {
            duration: outlineDurationMs,
            delay: Math.round(initialBeatMs + idx * outlineStepDelay),
            easing: 'cubic-bezier(0.36, 0.08, 0.28, 1)',
            fill: 'forwards',
          },
        );
        activeAnimations.push(anim);
      });

      const fillStartMs = initialBeatMs + 220;
      const fillWindowMs = 360;
      const fillStepDelay =
        fillEls.length > 1 ? fillWindowMs / (fillEls.length - 1) : 0;
      const fillStrokeDuration = 210;

      fillEls.forEach((pathEl, idx) => {
        const length = pathEl.getTotalLength();
        if (!length || !Number.isFinite(length) || typeof pathEl.animate !== 'function') {
          pathEl.style.strokeDasharray = '';
          pathEl.style.strokeDashoffset = '';
          return;
        }
        const anim = pathEl.animate(
          [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
          {
            duration: fillStrokeDuration,
            delay: Math.round(fillStartMs + idx * fillStepDelay),
            easing: 'cubic-bezier(0.28, 0.1, 0.25, 1)',
            fill: 'forwards',
          },
        );
        activeAnimations.push(anim);
      });

      if (guideEl && typeof guideEl.animate === 'function') {
        const guideAnim = guideEl.animate([{ opacity: 0.7 }, { opacity: 0 }], {
          duration: 240,
          delay: initialBeatMs + 390,
          easing: 'ease-out',
          fill: 'both',
        });
        activeAnimations.push(guideAnim);
      }

      if (typeof svg.animate === 'function') {
        const tugAnim = svg.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.09)' },
            { transform: 'scale(1)' },
          ],
          {
            duration: 240,
            delay: initialBeatMs + 660,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'none',
          },
        );
        activeAnimations.push(tugAnim);
      }
    }

    return () => {
      for (const anim of activeAnimations) {
        anim.cancel();
      }
      for (const pathEl of allAnimated) {
        pathEl.style.strokeDasharray = '';
        pathEl.style.strokeDashoffset = '';
      }
      if (guideEl) {
        guideEl.style.opacity = '';
      }
    };
  }, [animateStitch, animateUnstitch, fillSketchPaths, outlinePaths, stitchDelayMs, variant]);

  const svgElement = (
    <svg
      ref={svgRef}
      className="stitched-star__svg"
      width={size}
      height={size}
      viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
      aria-hidden="true"
      focusable="false"
    >
      {guidePaths.length > 0 ? (
        <g ref={guideGroupRef}>
          {guidePaths.map((info, index) => (
            <path
              key={`guide-${index}`}
              d={info.d}
              stroke={info.stroke || guideColor}
              strokeWidth={info.strokeWidth || guideWidth}
              strokeDasharray={guideDash}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </g>
      ) : null}

      {solidFillPaths.map((d, index) => (
        <path key={`solid-${index}`} d={d} fill={fillColor} stroke="none" />
      ))}

      <g ref={fillGroupRef}>
        {fillSketchPaths.map((d, index) => (
          <path
            key={`sketch-${index}`}
            d={d}
            stroke={fillColor || strokeColor}
            strokeWidth={1.15}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </g>

      <g ref={outlineGroupRef}>
        {outlinePaths.map((d, index) => (
          <path
            key={`outline-${index}`}
            d={d}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </g>
    </svg>
  );

  if (!interactive) {
    return (
      <span className="stitched-star stitched-star--static" style={style} aria-hidden="true">
        {svgElement}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="stitched-star"
      style={style}
      aria-label={label}
      onClick={onPress}
    >
      {svgElement}
      {dayLabel ? (
        <span
          className={`stitched-star__day stitched-star__day--${labelAnchor}`}
          aria-hidden="true"
        >
          {dayLabel}
        </span>
      ) : null}
    </button>
  );
}
