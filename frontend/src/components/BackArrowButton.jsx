import { useMemo } from 'react';
import rough from 'roughjs';
import { uiSounds } from '../lib/uiSounds.js';
import './BackArrowButton.css';

/**
 * Hand-sketched Rough.js back arrow (`<-`) button shared across all full-screen
 * unrolled sheets for a consistent, lightweight return affordance.
 */
export function BackArrowButton({
  onClick,
  label = 'Back to sky',
  seed = 29,
  className = '',
}) {
  const paths = useMemo(() => {
    const generator = rough.generator();
    const opts = {
      roughness: 1.35,
      bowing: 1.1,
      strokeWidth: 1.7,
      disableMultiStroke: true,
    };

    const stem = generator.curve(
      [
        [24.5, 10.2],
        [14.5, 9.7],
        [4.5, 10.1],
      ],
      { ...opts, seed },
    );
    const upper = generator.line(10.8, 4.2, 4.2, 10.0, { ...opts, seed: seed + 5 });
    const lower = generator.line(4.2, 10.0, 10.6, 15.8, { ...opts, seed: seed + 11 });

    return [
      ...generator.toPaths(stem),
      ...generator.toPaths(upper),
      ...generator.toPaths(lower),
    ];
  }, [seed]);

  return (
    <button
      type="button"
      className={className ? `back-arrow-btn ${className}` : 'back-arrow-btn'}
      aria-label={label}
      title={label}
      onClick={(event) => {
        uiSounds.playTap();
        onClick?.(event);
      }}
    >
      <svg
        width="28"
        height="20"
        viewBox="0 0 28 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        {paths.map((info, idx) => (
          <path
            key={`ba-${idx}`}
            d={info.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={info.strokeWidth || 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </button>
  );
}
