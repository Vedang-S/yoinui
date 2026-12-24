import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { useTheme } from '../themes/useTheme.js';
import './IntroSplash.css';

function buildIntroStarPaths(strokeColor) {
  const generator = rough.generator();
  const cx = 44;
  const cy = 44;
  const outerR = 30;
  const innerR = 13.5;
  const tilt = -0.14;
  const pts = [];

  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2 + tilt;
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad]);
  }

  const starDrawable = generator.polygon(pts, {
    seed: 19,
    roughness: 1.5,
    bowing: 1.15,
    stroke: strokeColor,
    strokeWidth: 2,
    disableMultiStroke: true,
  });

  const underlineDrawable = generator.line(6, 7, 134, 5, {
    seed: 43,
    roughness: 1.7,
    bowing: 1.3,
    stroke: strokeColor,
    strokeWidth: 1.8,
    disableMultiStroke: true,
  });

  return {
    starPaths: generator.toPaths(starDrawable),
    underlinePaths: generator.toPaths(underlineDrawable),
  };
}

export function IntroSplash({ onDone }) {
  const { theme, isLoading: themeLoading } = useTheme();
  const [exiting, setExiting] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const doneCalledRef = useRef(false);
  const exitTimerRef = useRef(null);

  const reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const accentColor = theme.colors?.threadGold;
  const artwork = useMemo(
    () => buildIntroStarPaths(accentColor || 'currentColor'),
    [accentColor],
  );

  const triggerExit = () => {
    setExiting((prev) => (prev ? prev : true));
  };

  useEffect(() => {
    const delayMs = reducedMotion ? 420 : 1150;
    const timer = setTimeout(() => {
      setMinElapsed(true);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [reducedMotion]);

  useEffect(() => {
    if (!minElapsed || themeLoading || exiting) return undefined;
    const t = setTimeout(() => {
      setExiting(true);
    }, 0);
    return () => clearTimeout(t);
  }, [exiting, minElapsed, themeLoading]);

  useEffect(() => {
    if (!exiting) return undefined;
    const exitMs = reducedMotion ? 160 : 520;
    exitTimerRef.current = setTimeout(() => {
      if (!doneCalledRef.current) {
        doneCalledRef.current = true;
        onDone?.();
      }
    }, exitMs);
    return () => clearTimeout(exitTimerRef.current);
  }, [exiting, onDone, reducedMotion]);

  useEffect(() => {
    const onKeyDown = () => {
      triggerExit();
    };
    window.addEventListener('keydown', onKeyDown, { once: true });
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className={exiting ? 'intro-splash intro-splash--exiting' : 'intro-splash'}
      role="status"
      aria-live="polite"
      aria-label="Loading yoinui"
      onClick={triggerExit}
    >
      <div className="intro-splash__center">
        <svg
          className="intro-splash__star"
          width="88"
          height="88"
          viewBox="0 0 88 88"
          aria-hidden="true"
          focusable="false"
        >
          {artwork.starPaths.map((info, idx) => (
            <path
              key={idx}
              className="intro-splash__star-path"
              d={info.d}
              pathLength="100"
              fill="none"
              stroke="var(--thread-gold)"
              strokeWidth={info.strokeWidth || 2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>

        <div className="intro-splash__wordmark-wrap">
          <span className="intro-splash__wordmark">yoinui</span>
          <svg
            className="intro-splash__underline"
            width="140"
            height="14"
            viewBox="0 0 140 14"
            aria-hidden="true"
            focusable="false"
          >
            {artwork.underlinePaths.map((info, idx) => (
              <path
                key={idx}
                className="intro-splash__underline-path"
                d={info.d}
                pathLength="100"
                fill="none"
                stroke="var(--thread-gold)"
                strokeWidth={info.strokeWidth || 1.8}
                strokeLinecap="round"
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
