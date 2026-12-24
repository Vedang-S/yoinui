import { useEffect, useState } from 'react';
import { useTheme } from '../themes/useTheme.js';
import './SkyBackground.css';

function ClothSurface({ surfaceTheme, className = '' }) {
  const { image, repeat, size, opacity, edgeFolds, scrim } = surfaceTheme.background;
  const shadowColor = surfaceTheme.colors.clothShadow;
  const [loadedImageUrl, setLoadedImageUrl] = useState(null);

  useEffect(() => {
    if (!image) return undefined;

    let active = true;
    const probe = new Image();
    probe.onload = () => {
      if (active) setLoadedImageUrl(image);
    };
    probe.onerror = () => {
      if (active) setLoadedImageUrl(null);
    };
    probe.src = image;

    return () => {
      active = false;
    };
  }, [image]);

  const showTexture = Boolean(image && loadedImageUrl === image);

  return (
    <div
      className={className ? `sky-background__surface ${className}` : 'sky-background__surface'}
      style={{ backgroundColor: surfaceTheme.colors.cloth }}
    >
      {showTexture ? (
        <div
          className="sky-background__texture"
          style={{
            backgroundImage: `url("${image}")`,
            backgroundRepeat: repeat,
            backgroundSize: size,
            opacity,
          }}
        />
      ) : null}

      {scrim ? (
        <div
          className="sky-background__scrim"
          style={{ backgroundColor: scrim }}
        />
      ) : null}

      {edgeFolds ? (
        <div
          className="sky-background__folds"
          style={{
            boxShadow: `
              inset 16px 26px 54px -16px ${shadowColor},
              inset -24px -42px 64px -16px ${shadowColor},
              inset -8px 12px 32px -18px ${shadowColor},
              inset 12px -10px 34px -18px ${shadowColor}
            `,
          }}
        />
      ) : null}
    </div>
  );
}

export function SkyBackground({ contained = false }) {
  const { theme, themeTransition } = useTheme();

  return (
    <div
      className={contained ? 'sky-background sky-background--contained' : 'sky-background'}
      aria-hidden="true"
    >
      {themeTransition ? (
        <>
          <ClothSurface surfaceTheme={themeTransition.fromTheme} />
          <div key={themeTransition.id} className="sky-background__waterfall">
            <ClothSurface surfaceTheme={theme} />
          </div>
          <div
            key={`crest-${themeTransition.id}`}
            className="sky-background__crest-track"
          >
            <svg
              className="sky-background__crest"
              viewBox="0 0 1200 44"
              preserveAspectRatio="none"
              focusable="false"
            >
              <path
                d="M0 0 H1200 V14 C1040 38, 860 4, 640 24 C420 44, 210 8, 0 26 Z"
                fill={theme.colors.cloth}
              />
            </svg>
          </div>
        </>
      ) : (
        <ClothSurface surfaceTheme={theme} />
      )}
    </div>
  );
}
