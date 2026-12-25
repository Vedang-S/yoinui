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
  friendCompanion = null,
  friendSolo = false,
  sealed = false,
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

  const isStitchedVariant = variant === 'saved' || variant === 'favourite';
  const customThreadColor =
    isStitchedVariant && threadId ? resolveThreadColor(theme, threadId) : null;

  const strokeColor =
    customThreadColor ?? (colors[styleSpec.strokeToken] ?? colors.threadGold);
  const fillColor =
    styleSpec.fill !== 'none'
      ? (customThreadColor ?? (colors[styleSpec.fillToken] ?? strokeColor))
      : undefined;
  const strokeWidth =
    variant === 'favourite' ? (styleSpec.strokeWidth ?? 1.9) : (styleSpec.strokeWidth ?? 1.75);
  const dashArray = styleSpec.dashArray ?? undefined;
  const jitter = dayShape.jitter ?? 0.14;
  const guideColor = colors[dayShape.emptyToday?.strokeToken] ?? colors.threadGold;
  const guideWidth = dayShape.emptyToday?.strokeWidth ?? 1.75;
  const guideDash = dayShape.emptyToday?.dashArray ?? '5 4';

  const needsGuide = (animateStitch || animateUnstitch) && isStitchedVariant;
  const companionSeed = friendCompanion?.seed ?? null;
  const companionCount = friendCompanion?.count ?? 0;
  const companionColor = friendCompanion
    ? (resolveThreadColor(theme, friendCompanion.threadId) ?? colors.threadGold)
    : null;

  const {
    outlinePaths,
    fillSketchPaths,
    solidFillPaths,
    guidePaths,
    favEchoPaths,
    companionPaths,
  } = useMemo(() => {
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
      hachureGap: variant === 'favourite' ? 3.8 : 4.5,
      fillWeight: variant === 'favourite' ? 1.3 : 1.15,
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

    const echoes =
      variant === 'favourite'
        ? generator.toPaths(
            generator.polygon(vertices, {
              ...dayShape.rough,
              seed: seed + 19,
              stroke: colors.threadGold,
              strokeWidth: 1.05,
              disableMultiStroke: true,
            }),
          )
        : [];

    let companions = [];
    if (companionSeed !== null && companionColor) {
      const cVerts = buildStarVertices(
        dayShape.points ?? 5,
        dayShape.innerRatio ?? 0.43,
        jitter,
        companionSeed,
      );
      companions = generator.toPaths(
        generator.polygon(cVerts, {
          ...dayShape.rough,
          seed: companionSeed,
          stroke: companionColor,
          strokeWidth: 2.1,
          fill: companionColor,
          fillStyle: 'hachure',
          hachureGap: 6,
          fillWeight: 1.25,
          disableMultiStroke: true,
        }),
      );
    }

    return {
      outlinePaths: outlines,
      fillSketchPaths: sketches,
      solidFillPaths: solids,
      guidePaths: guides,
      favEchoPaths: echoes,
      companionPaths: companions,
    };
  }, [
    colors.threadGold,
    companionColor,
    companionSeed,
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
    variant,
  ]);

  useLayoutEffect(() => {
    if ((!animateStitch && !animateUnstitch) || !isStitchedVariant) return undefined;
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
  }, [animateStitch, animateUnstitch, fillSketchPaths, isStitchedVariant, outlinePaths, stitchDelayMs]);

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
      {companionPaths.length > 0 ? (
        <g className="stitched-star__companion">
          <g transform="translate(49 17) rotate(16) scale(0.54) translate(-34 -34)">
            {companionPaths.map((info, index) => (
              <path
                key={`comp-${index}`}
                d={info.d}
                stroke={info.stroke || companionColor}
                strokeWidth={info.strokeWidth || 2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          </g>
          {companionCount > 1 ? (
            <circle
              cx="60"
              cy="9"
              r="2.1"
              fill={companionColor}
              className="stitched-star__companion-extra"
            />
          ) : null}
        </g>
      ) : null}

      {favEchoPaths.length > 0 && !sealed ? (
        <g className="stitched-star__fav-echo">
          <g transform="translate(34 34) scale(1.18) translate(-34 -34)">
            {favEchoPaths.map((info, index) => (
              <path
                key={`echo-${index}`}
                d={info.d}
                stroke={info.stroke || colors.threadGold}
                strokeWidth={info.strokeWidth || 1.05}
                strokeDasharray="3.5 3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          </g>
        </g>
      ) : null}

      {variant === 'favourite' && !sealed ? (
        <g className="stitched-star__sparks">
          <path
            className="stitched-star__spark stitched-star__spark--1"
            d="M11 8 L12.2 12 L16.2 13.2 L12.2 14.4 L11 18.4 L9.8 14.4 L5.8 13.2 L9.8 12 Z"
            fill={colors.threadGold}
          />
          <path
            className="stitched-star__spark stitched-star__spark--2"
            d="M55 9 L56 12.2 L59.2 13.2 L56 14.2 L55 17.4 L54 14.2 L50.8 13.2 L54 12.2 Z"
            fill={colors.thread}
          />
          <path
            className="stitched-star__spark stitched-star__spark--3"
            d="M56 48 L57 50.8 L59.8 51.8 L57 52.8 L56 55.6 L55 52.8 L52.2 51.8 L55 50.8 Z"
            fill={colors.threadGold}
          />
          <path
            className="stitched-star__spark stitched-star__spark--4"
            d="M12 49 L12.8 51.2 L15 52 L12.8 52.8 L12 55 L11.2 52.8 L9 52 L11.2 51.2 Z"
            fill={colors.thread}
          />
        </g>
      ) : null}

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
        <path
          key={`solid-${index}`}
          d={d}
          fill={fillColor}
          opacity={sealed ? 0.72 : undefined}
          stroke="none"
        />
      ))}

      <g ref={fillGroupRef} opacity={sealed ? 0.72 : undefined}>
        {fillSketchPaths.map((d, index) => (
          <path
            key={`sketch-${index}`}
            d={d}
            stroke={fillColor || strokeColor}
            strokeWidth={variant === 'favourite' ? 1.3 : 1.15}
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

      {variant === 'favourite' && !sealed ? (
        <circle
          cx="34"
          cy="34"
          r="2.6"
          fill={colors.cloth}
          stroke={colors.threadGold}
          strokeWidth="1.4"
          className="stitched-star__fav-knot"
        />
      ) : null}

      {sealed ? (
        <g className="stitched-star__seal-ribbon">
          {/* Wrapped cloth ribbon band cinched across the star waist */}
          <path
            d="M17 42 Q34 31 51 22"
            stroke={colors.cloth}
            strokeWidth="7.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M17 42 Q34 31 51 22"
            stroke={colors.threadGold}
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M19 40.8 Q34 31 49 23.2"
            stroke={colors.cloth}
            strokeWidth="0.9"
            strokeDasharray="2.5 2.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.55"
          />

          {/* Flowing swallowtail ribbon tails */}
          <g className="stitched-star__ribbon-tails">
            <path
              d="M39 29 C36 37 33 44 29 53 L32.5 51 L34.5 54 C38 45 40 38 41.5 30 Z"
              fill={colors.threadGold}
              stroke={colors.cloth}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M42.5 28.5 C46 35.5 49 42.5 53 49.5 L49 48.5 L47.5 52 C44 45 42 37.5 40.5 30 Z"
              fill={colors.threadGold}
              stroke={colors.cloth}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>

          {/* Sculpted folded bow loops */}
          <path
            d="M41 27 C34 19 25 21 27 28 C28.5 32.5 35.5 30.5 41 27 Z"
            fill={colors.threadGold}
            stroke={colors.cloth}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <path
            d="M31.5 26.2 C34 25.5 36.5 26 38.5 27"
            stroke={colors.cloth}
            strokeWidth="0.95"
            strokeLinecap="round"
            fill="none"
            opacity="0.6"
          />
          <path
            d="M41 27 C46 17 55.5 18.5 54.5 25.5 C53.5 30.5 46.5 29.5 41 27 Z"
            fill={colors.threadGold}
            stroke={colors.cloth}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <path
            d="M50.5 23.6 C48 24.4 45.5 25.5 43.2 26.6"
            stroke={colors.cloth}
            strokeWidth="0.95"
            strokeLinecap="round"
            fill="none"
            opacity="0.6"
          />

          {/* Snug centre knot */}
          <rect
            x="38"
            y="24"
            width="6.4"
            height="6.4"
            rx="2.2"
            transform="rotate(-14 41.2 27.2)"
            fill={colors.threadGold}
            stroke={colors.cloth}
            strokeWidth="1.25"
          />
        </g>
      ) : null}
    </svg>
  );

  const rootClasses = [
    'stitched-star',
    !interactive ? 'stitched-star--static' : '',
    friendSolo ? 'stitched-star--shared-solo' : '',
    variant === 'favourite' && !sealed ? 'stitched-star--favourite' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!interactive) {
    return (
      <span className={rootClasses} style={style} aria-hidden="true">
        {svgElement}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={rootClasses}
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
