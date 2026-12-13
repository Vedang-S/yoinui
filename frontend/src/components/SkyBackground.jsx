import { useEffect, useState } from 'react';
import { useTheme } from '../themes/useTheme.js';
import './SkyBackground.css';

export function SkyBackground({ contained = false }) {
  const { theme } = useTheme();
  const { image, repeat, size, opacity, edgeFolds, scrim } = theme.background;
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
      className={contained ? 'sky-background sky-background--contained' : 'sky-background'}
      aria-hidden="true"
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

      {edgeFolds ? <div className="sky-background__folds" /> : null}
    </div>
  );
}
