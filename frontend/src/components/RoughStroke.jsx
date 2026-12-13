import { useMemo } from 'react';
import rough from 'roughjs';
import { useTheme } from '../themes/useTheme.js';

/**
 * Renders hand-sketched Rough.js thread strokes:
 * - 'underline': uneven running-stitch line under the month heading
 * - 'small-underline': compact sketchy underline for inline buttons
 */
export function RoughStroke({
  seed = 31,
  variant = 'underline',
  width = 180,
  height = 14,
  preserveAspectRatio,
  className = '',
}) {
  const { theme } = useTheme();
  const { colors, craft } = theme;

  const isSmall = variant === 'small-underline';
  const spec = craft.underline;
  const strokeColor = colors[spec.strokeToken] ?? colors.threadGold;
  const opacity = isSmall ? 0.72 : 0.9;

  const paths = useMemo(() => {
    const generator = rough.generator();
    const drawable = generator.curve(
      [
        [3, height * 0.56],
        [width * 0.34, height * 0.44],
        [width * 0.68, height * 0.62],
        [width - 3, height * 0.46],
      ],
      {
        seed,
        roughness: spec.roughness ?? 2.0,
        bowing: spec.bowing ?? 1.6,
        stroke: strokeColor,
        strokeWidth: isSmall ? 1.15 : (spec.strokeWidth ?? 1.35),
        disableMultiStroke: isSmall,
      },
    );

    return generator.toPaths(drawable);
  }, [
    height,
    isSmall,
    seed,
    spec.bowing,
    spec.roughness,
    spec.strokeWidth,
    strokeColor,
    width,
  ]);

  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={preserveAspectRatio}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', overflow: 'visible', opacity }}
    >
      {paths.map((info, index) => (
        <path
          key={index}
          d={info.d}
          fill="none"
          stroke={info.stroke || strokeColor}
          strokeWidth={info.strokeWidth || spec.strokeWidth}
          strokeDasharray={spec.dashArray}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
