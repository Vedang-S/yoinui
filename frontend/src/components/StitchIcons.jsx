import { useMemo } from 'react';
import rough from 'roughjs';

/**
 * Rough.js diagonal cross-tack SVG used at scrapbook print and frame corners.
 */
export function CornerTack({
  seed,
  color,
  size = 18,
  strokeWidth = 1.45,
  className,
}) {
  const paths = useMemo(() => {
    const generator = rough.generator();
    const a = generator.line(3, 15, 16, 3, {
      seed,
      roughness: 1.4,
      stroke: color,
      strokeWidth,
      disableMultiStroke: true,
    });
    const b = generator.line(6, 4, 15, 13, {
      seed: seed + 7,
      roughness: 1.4,
      stroke: color,
      strokeWidth: Math.max(1.2, strokeWidth - 0.12),
      disableMultiStroke: true,
    });
    return [...generator.toPaths(a), ...generator.toPaths(b)];
  }, [color, seed, strokeWidth]);

  return (
    <svg
      className={className}
      width={size}
      height={size}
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
          strokeWidth={info.strokeWidth || strokeWidth}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/**
 * Clean diagonal cross-stitch X motif used at modal and keepsake card corners.
 */
export function CornerCrossStitch({ size = 16, className }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 16 16 4" />
      <path d="M5 5 15 15" />
    </svg>
  );
}

/**
 * Crisp close (×) icon shared across sheets and modals.
 */
export function CloseIcon({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
