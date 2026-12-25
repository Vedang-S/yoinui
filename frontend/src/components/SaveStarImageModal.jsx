import { useEffect, useMemo, useRef, useState } from 'react';
import { triggerFileDownload } from '../lib/exportFormats.js';
import { getStarSeed } from '../lib/starField.js';
import {
  buildStarImageFilename,
  getFrameById,
  pickRandomTagAlign,
  STAR_IMAGE_FRAMES,
  TAG_ALIGNMENTS,
} from '../lib/starImageFrames.js';
import {
  ensureExportFontsReady,
  exportCanvasToPngBlob,
  loadStarExportAssets,
  renderStarToCanvas,
} from '../lib/starImageRenderer.js';
import { uiSounds } from '../lib/uiSounds.js';
import { useTheme } from '../themes/useTheme.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { SkyBackground } from './SkyBackground.jsx';
import './SaveStarImageModal.css';

const TAG_ALIGN_LABELS = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
};

function MiniStarIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="m12 3.2 2.65 5.42 5.95.86-4.3 4.2 1.02 5.92L12 16.8l-5.32 2.8 1.02-5.92-4.3-4.2 5.95-.86Z" />
    </svg>
  );
}

function DownloadPngIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 19h14" />
    </svg>
  );
}

function SharePngIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 14V4" />
      <path d="m8 8 4-4 4 4" />
      <path d="M6 12v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-7" />
    </svg>
  );
}

function FrameMiniIcon({ frameId }) {
  switch (frameId) {
    case 'postage-stamp':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect
            x="6"
            y="5"
            width="28"
            height="36"
            rx="1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeDasharray="2 3"
          />
          <rect
            x="10"
            y="9"
            width="20"
            height="28"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            opacity="0.7"
          />
          <circle cx="26" cy="14" r="3.5" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
        </svg>
      );
    case 'polaroid-keepsake':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect
            x="6"
            y="5"
            width="28"
            height="36"
            rx="2"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <rect x="9.5" y="8.5" width="21" height="23" fill="var(--cloth)" stroke="currentColor" strokeWidth="1" />
        </svg>
      );
    case 'constellation-map':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect x="7" y="5" width="26" height="36" fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
          <path d="M9 14V8h6M25 8h6v6M31 32v6h-6M15 38H9v-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 19a11 11 0 0 1 16 0" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
        </svg>
      );
    case 'pressed-herbarium':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect x="6" y="5" width="28" height="36" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
          <rect x="9" y="8" width="22" height="30" fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
          <path d="M10 18c3-4 6-6 9-7M21 35c3-1 6-3 9-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'quilt-patchwork':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect x="6" y="5" width="28" height="36" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="4 2.5" />
          <path d="M6 5h8l-8 8zM34 5h-8l8 8zM6 41h8l-8-8zM34 41h-8l8-8z" fill="currentColor" opacity="0.65" />
        </svg>
      );
    case 'washi-tape':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect x="8" y="8" width="24" height="30" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
          <path d="M4 11l8-6 2 3-8 6zM36 11l-8-6-2 3 8 6zM4 35l8 6 2-3-8-6zM36 35l-8 6-2-3 8-6z" fill="currentColor" opacity="0.65" />
        </svg>
      );
    case 'storybook-arch':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <path
            d="M7 40V19Q7 6 20 6Q33 6 33 19V40Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="3.5 2.5"
          />
          <circle cx="20" cy="14" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'wax-seal':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect x="6" y="5" width="28" height="36" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.75" />
          <path d="M8 18h24M8 30h24" stroke="currentColor" strokeWidth="0.9" opacity="0.35" />
          <circle cx="14" cy="34" r="4.2" fill="currentColor" />
        </svg>
      );
    case 'clean-cloth':
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <path d="M7 11V6h5M28 6h5v5M33 35v5h-5M12 40H7v-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
          <circle cx="20" cy="22" r="2.2" fill="currentColor" opacity="0.6" />
        </svg>
      );
    case 'stitched-linen':
    default:
      return (
        <svg viewBox="0 0 40 46" className="save-image-modal__frame-icon" aria-hidden="true">
          <rect
            x="6"
            y="5"
            width="28"
            height="36"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <path d="m4 7 4-4m-4 0 4 4m24 34 4-4m-4 0 4 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function SaveStarImageModal({
  dateKey,
  entry,
  media = [],
  friendSketch = null,
  authorLabel = null,
  onClose,
}) {
  const { theme } = useTheme();
  const dialogRef = useRef(null);
  const canvasRef = useRef(null);
  const assetsRef = useRef(null);

  const [frameId, setFrameId] = useState(STAR_IMAGE_FRAMES[0].id);
  const [tagAlign, setTagAlign] = useState(() => pickRandomTagAlign());
  const [assetState, setAssetState] = useState({ token: null, error: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');

  const assetToken = useMemo(
    () => ({ media, theme, friendSketch }),
    [friendSketch, media, theme],
  );
  const assetsReady = assetState.token === assetToken;
  const error = actionError || (assetsReady ? assetState.error : '');

  const activeFrame = useMemo(() => getFrameById(frameId), [frameId]);
  const modalSeed = entry?.seed ?? getStarSeed(dateKey);

  const canShareFile = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      const probe = new File([new Uint8Array([137, 80, 78, 71])], 'star.png', {
        type: 'image/png',
      });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    async function prepare() {
      try {
        await ensureExportFontsReady();
        const loaded = await loadStarExportAssets({ media, theme, friendSketch });
        if (cancelled) {
          loaded.cleanup();
          return;
        }
        assetsRef.current?.cleanup();
        assetsRef.current = loaded;
        setAssetState({ token: assetToken, error: '' });
      } catch {
        if (!cancelled) {
          setAssetState({
            token: assetToken,
            error: 'Could not prepare the preview on this device.',
          });
        }
      }
    }

    prepare();

    return () => {
      cancelled = true;
      assetsRef.current?.cleanup();
      assetsRef.current = null;
    };
  }, [assetToken, friendSketch, media, theme]);

  useEffect(() => {
    if (!assetsReady || !canvasRef.current) return;
    try {
      renderStarToCanvas(canvasRef.current, {
        dateKey,
        entry,
        media,
        theme,
        frameId,
        tagAlign,
        authorLabel,
        friendSketch,
        assets: assetsRef.current,
      });
    } catch {
      queueMicrotask(() => {
        setActionError('Could not draw this frame preview.');
      });
    }
  }, [assetsReady, authorLabel, dateKey, entry, frameId, friendSketch, media, tagAlign, theme]);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = setTimeout(() => setFeedback(''), 2600);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleSavePng = async () => {
    if (!canvasRef.current || !assetsReady || isSaving) return;
    setIsSaving(true);
    setActionError('');
    setFeedback('');
    try {
      const blob = await exportCanvasToPngBlob(canvasRef.current);
      const filename = buildStarImageFilename(dateKey, frameId);
      triggerFileDownload(blob, filename, 'image/png');
      uiSounds.playTap();
      setFeedback('Saved as PNG');
    } catch (err) {
      setActionError(err?.message || 'Could not save this image.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSharePng = async () => {
    if (!canvasRef.current || !assetsReady || isSaving || !canShareFile) return;
    setIsSaving(true);
    setActionError('');
    setFeedback('');
    try {
      const blob = await exportCanvasToPngBlob(canvasRef.current);
      const filename = buildStarImageFilename(dateKey, frameId);
      const file = new File([blob], filename, { type: 'image/png' });
      await navigator.share({ files: [file], title: 'Yoinui star' });
      uiSounds.playTap();
      setFeedback('Shared');
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setActionError('Could not share this image. Try saving PNG instead.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="save-image-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Save star as image"
      tabIndex={-1}
    >
      <SkyBackground contained />
      <div className="save-image-modal__shell">
        <header className="save-image-modal__topbar">
          <BackArrowButton
            onClick={onClose}
            label="Back to star"
            seed={17}
          />
          <h2 className="save-image-modal__title">Save as image</h2>
          <span className="save-image-modal__topbar-spacer" aria-hidden="true" />
        </header>

        <main className="save-image-modal__stage">
          <div className="save-image-modal__preview-wrap">
            {!assetsReady ? (
              <p className="save-image-modal__status" role="status">
                Stitching preview…
              </p>
            ) : null}
            <canvas
              ref={canvasRef}
              className={
                assetsReady
                  ? 'save-image-modal__canvas'
                  : 'save-image-modal__canvas save-image-modal__canvas--hidden'
              }
              aria-label={`Preview of saved star with ${activeFrame.name} frame`}
            />
          </div>

          <div className="save-image-modal__tag-bar">
            <span className="save-image-modal__tag-label">
              <MiniStarIcon />
              <span>yoinui mark</span>
            </span>
            <div
              className="save-image-modal__tag-group"
              role="radiogroup"
              aria-label="yoinui tag position"
            >
              {TAG_ALIGNMENTS.map((align, idx) => {
                const active = tagAlign === align;
                const strokeWidth = align === 'center' ? 48 : align === 'right' ? 40 : 32;
                return (
                  <button
                    key={align}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={
                      active
                        ? 'save-image-modal__tag-opt save-image-modal__tag-opt--active'
                        : 'save-image-modal__tag-opt'
                    }
                    onClick={() => {
                      if (tagAlign !== align) {
                        uiSounds.playTap();
                        setTagAlign(align);
                      }
                    }}
                  >
                    <span>{TAG_ALIGN_LABELS[align]}</span>
                    <span
                      className={
                        active
                          ? 'save-image-modal__tag-line save-image-modal__tag-line--active'
                          : 'save-image-modal__tag-line'
                      }
                      aria-hidden="true"
                    >
                      <RoughStroke
                        variant="small-underline"
                        seed={modalSeed + idx * 7}
                        width={strokeWidth}
                        height={7}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="save-image-modal__frame-meta">
            <p className="save-image-modal__frame-name">{activeFrame.name}</p>
            <p className="save-image-modal__frame-desc">
              {activeFrame.description} 
            </p>
          </div>

          {error ? (
            <p className="save-image-modal__error" role="alert">
              {error}
            </p>
          ) : null}

          {feedback ? (
            <p className="save-image-modal__feedback" role="status">
              {feedback}
            </p>
          ) : null}
        </main>

        <section className="save-image-modal__controls" aria-label="Frame options">
          <div
            className="save-image-modal__strip"
            role="radiogroup"
            aria-label="Choose a frame"
          >
            {STAR_IMAGE_FRAMES.map((frame) => {
              const selected = frame.id === frameId;
              return (
                <button
                  key={frame.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={
                    selected
                      ? 'save-image-modal__frame-card save-image-modal__frame-card--active'
                      : 'save-image-modal__frame-card'
                  }
                  onClick={() => {
                    uiSounds.playTap();
                    setFrameId(frame.id);
                    setFeedback('');
                    setActionError('');
                  }}
                >
                  <FrameMiniIcon frameId={frame.id} />
                  <span className="save-image-modal__frame-label">{frame.name}</span>
                </button>
              );
            })}
          </div>

          <div className="save-image-modal__actions">
            {canShareFile ? (
              <button
                type="button"
                className="save-image-modal__share-btn"
                disabled={!assetsReady || isSaving}
                onClick={handleSharePng}
              >
                <span className="save-image-modal__share-label">
                  <SharePngIcon />
                  <span>Share</span>
                </span>
                <RoughStroke
                  variant="small-underline"
                  seed={modalSeed + 53}
                  width={64}
                  height={7}
                />
              </button>
            ) : null}

            <div className="save-image-modal__save-wrap">
              <RoughPatch seed={modalSeed + 41} tone="gold">
                <button
                  type="button"
                  className="save-image-modal__save-btn"
                  disabled={!assetsReady || isSaving}
                  onClick={handleSavePng}
                >
                  <DownloadPngIcon />
                  <span>{isSaving ? 'Saving…' : 'Save PNG'}</span>
                </button>
              </RoughPatch>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
