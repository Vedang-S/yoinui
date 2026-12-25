import { Suspense, useEffect, useRef, useState } from 'react';
import { createRetryableLazy } from '../lib/lazyWithRetry.js';
import { BACKGROUND_ANIMATION_OPTIONS } from '../lib/skyAnimations.js';
import { uiSounds } from '../lib/uiSounds.js';
import {
  decodeThemeShareCode,
  encodeThemeShareCode,
} from '../themes/themeShareCode.js';
import { useTheme } from '../themes/useTheme.js';
import { ScrapbookOptionCarousel } from './ScrapbookOptionCarousel.jsx';
import { SheetErrorBoundary, SheetLoadingFallback } from './SheetBoundary.jsx';
import './ThemeManager.css';

const CustomThemeCreator = createRetryableLazy(() =>
  import('./CustomThemeCreator.jsx').then((mod) => ({
    default: mod.CustomThemeCreator,
  })),
);

export function ThemeManager({ viewedDisplayMonth, onError }) {
  const {
    theme,
    availableThemes,
    favouriteThemeId,
    ambientMotionOverride,
    setMonthTheme,
    setFavouriteTheme,
    setAmbientMotionOverride,
    saveUserTheme,
    deleteUserTheme,
  } = useTheme();

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorRetryNonce, setCreatorRetryNonce] = useState(0);
  const [editingTheme, setEditingTheme] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(null);
  const decodeSeqRef = useRef(0);

  useEffect(() => {
    if (!importOpen) return undefined;
    const trimmed = importCode.trim();
    if (!trimmed) {
      return undefined;
    }

    decodeSeqRef.current += 1;
    const seqId = decodeSeqRef.current;
    let cancelled = false;

    decodeThemeShareCode(trimmed)
      .then((result) => {
        if (cancelled || decodeSeqRef.current !== seqId) return;
        setImportPreview(result);
        setImportError(null);
      })
      .catch((err) => {
        if (cancelled || decodeSeqRef.current !== seqId) return;
        setImportPreview(null);
        setImportError(
          err instanceof Error ? err.message : 'That cloth code could not be read.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [importCode, importOpen]);

  const builtInThemes = availableThemes.filter((item) => !item.isCustom);
  const customThemeList = availableThemes.filter((item) => item.isCustom);

  const handleSelectMonth = async (themeId) => {
    uiSounds.playTap();
    onError?.(null);
    try {
      await setMonthTheme(themeId);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not switch cloth theme.');
    }
  };

  const handleMakeDefault = async (themeId) => {
    uiSounds.playTap();
    onError?.(null);
    try {
      await setFavouriteTheme(themeId);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not save default theme.');
    }
  };

  const handleRandomizeLive = async () => {
    uiSounds.playTap();
    onError?.(null);
    try {
      const themePool =
        availableThemes.length > 1
          ? availableThemes.filter((item) => item.id !== theme.id)
          : availableThemes;
      const pickedTheme =
        themePool[Math.floor(Math.random() * themePool.length) % themePool.length];

      const motionChoices = BACKGROUND_ANIMATION_OPTIONS.filter(
        (opt) => opt.id !== 'none',
      );
      const filteredMotions =
        motionChoices.length > 1
          ? motionChoices.filter((opt) => opt.id !== ambientMotionOverride)
          : motionChoices;
      const pickedMotion =
        filteredMotions[
          Math.floor(Math.random() * filteredMotions.length) % filteredMotions.length
        ];

      if (pickedTheme) {
        await setMonthTheme(pickedTheme.id);
      }
      if (pickedMotion) {
        await setAmbientMotionOverride(pickedMotion.id);
      }
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Could not randomize cloth right now.',
      );
    }
  };

  const handleDeleteCustom = async (themeId) => {
    uiSounds.playTap();
    onError?.(null);
    try {
      await deleteUserTheme(themeId);
      setShareFeedback((prev) => (prev?.themeId === themeId ? null : prev));
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not remove custom theme.');
    }
  };

  const handleShareCustom = async (item) => {
    uiSounds.playTap();
    onError?.(null);
    try {
      const { code, droppedPhoto } = await encodeThemeShareCode(item);
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(code);
          copied = true;
        } catch {
          copied = false;
        }
      }
      setShareFeedback({
        themeId: item.id,
        themeName: item.name,
        code,
        copied,
        droppedPhoto,
      });
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not create cloth code.');
    }
  };

  const handleCopyShareCode = async () => {
    if (!shareFeedback?.code) return;
    uiSounds.playTap();
    try {
      await navigator.clipboard?.writeText(shareFeedback.code);
      setShareFeedback((prev) => (prev ? { ...prev, copied: true } : prev));
    } catch {
      setShareFeedback((prev) => (prev ? { ...prev, copied: false } : prev));
    }
  };

  const handleToggleImport = () => {
    uiSounds.playTap();
    onError?.(null);
    setImportOpen((open) => !open);
    setImportCode('');
    setImportPreview(null);
    setImportError(null);
  };

  const handleImportChange = (event) => {
    const nextValue = event.target.value;
    setImportCode(nextValue);
    if (!nextValue.trim()) {
      decodeSeqRef.current += 1;
      setImportPreview(null);
      setImportError(null);
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview?.theme || importBusy) return;
    setImportBusy(true);
    onError?.(null);
    try {
      await saveUserTheme(importPreview.theme, { applyToMonth: true });
      uiSounds.playStitchComplete();
      setImportOpen(false);
      setImportCode('');
      setImportPreview(null);
      setImportError(null);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Could not import that cloth code.',
      );
    } finally {
      setImportBusy(false);
    }
  };

  if (creatorOpen) {
    const closeCreator = () => {
      setCreatorOpen(false);
      setEditingTheme(null);
    };
    const retryCreator = () => {
      CustomThemeCreator.reset();
      setCreatorRetryNonce((n) => n + 1);
    };
    return (
      <SheetErrorBoundary
        resetKey={`creator-${creatorRetryNonce}`}
        onClose={closeCreator}
        onRetry={retryCreator}
        inline
      >
        <Suspense
          fallback={
            <SheetLoadingFallback
              label="Opening cloth studio…"
              onClose={closeCreator}
            />
          }
        >
          <CustomThemeCreator
            initialTheme={editingTheme}
            onSaved={closeCreator}
            onCancel={closeCreator}
          />
        </Suspense>
      </SheetErrorBoundary>
    );
  }

  const renderCard = (item, isCustom) => {
    const isActive = item.id === theme.id;
    const isDefault = item.id === favouriteThemeId;
    return (
      <div
        key={item.id}
        className={
          isActive
            ? 'theme-manager__card theme-manager__card--active'
            : 'theme-manager__card'
        }
      >
        <button
          type="button"
          className="theme-manager__pick"
          aria-pressed={isActive}
          onClick={() => handleSelectMonth(item.id)}
        >
          <span
            className="theme-manager__tile-banner"
            style={{ backgroundColor: item.colors.cloth }}
            aria-hidden="true"
          >
            <span className="theme-manager__swatches">
              <span
                className="theme-manager__swatch"
                style={{ backgroundColor: item.colors.thread }}
              />
              <span
                className="theme-manager__swatch"
                style={{ backgroundColor: item.colors.threadGold }}
              />
            </span>
          </span>
          <span className="theme-manager__name">{item.name}</span>
          {isActive || isDefault ? (
            <span className="theme-manager__badges">
              {isActive ? <span className="theme-manager__badge">Active</span> : null}
              {isDefault ? (
                <span className="theme-manager__badge theme-manager__badge--soft">
                  Default
                </span>
              ) : null}
            </span>
          ) : null}
        </button>

        <div className="theme-manager__actions">
          {!isDefault ? (
            <button
              type="button"
              className="theme-manager__link"
              onClick={() => handleMakeDefault(item.id)}
            >
              Default
            </button>
          ) : null}
          {isCustom ? (
            <>
              <button
                type="button"
                className="theme-manager__link"
                onClick={() => handleShareCustom(item)}
              >
                Share
              </button>
              <button
                type="button"
                className="theme-manager__link"
                onClick={() => {
                  uiSounds.playTap();
                  setEditingTheme(item);
                  setCreatorOpen(true);
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="theme-manager__link theme-manager__link--soft"
                onClick={() => handleDeleteCustom(item.id)}
              >
                Delete
              </button>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="theme-manager">
      <div className="theme-manager__head">
        <p className="theme-manager__note">
          Each month remembers the cloth it was stitched on. Showing {viewedDisplayMonth}.
        </p>
        <div className="theme-manager__head-actions">
          <button
            type="button"
            className="theme-manager__create-btn"
            onClick={() => {
              uiSounds.playTap();
              setEditingTheme(null);
              setCreatorOpen(true);
            }}
          >
            + Create custom cloth
          </button>
          <button
            type="button"
            className="theme-manager__randomize-btn"
            onClick={handleRandomizeLive}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="3" />
              <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" />
            </svg>
            <span>Surprise me</span>
          </button>
          <button
            type="button"
            className="theme-manager__import-btn"
            aria-expanded={importOpen}
            onClick={handleToggleImport}
          >
            Import code
          </button>
        </div>
      </div>

      {importOpen ? (
        <div className="theme-manager__import-panel">
          <label className="theme-manager__import-label" htmlFor="cloth-code-input">
            Paste a Yoinui cloth code
          </label>
          <textarea
            id="cloth-code-input"
            rows={3}
            className="theme-manager__import-input"
            placeholder="YOINUI-CLOTH-v1:..."
            value={importCode}
            onChange={handleImportChange}
            spellCheck={false}
          />
          {importError ? (
            <p className="theme-manager__import-error" role="alert">
              {importError}
            </p>
          ) : null}
          {importPreview?.theme ? (
            <div className="theme-manager__import-preview">
              <span
                className="theme-manager__import-preview-banner"
                style={{ backgroundColor: importPreview.theme.colors.cloth }}
                aria-hidden="true"
              >
                <span className="theme-manager__swatches">
                  <span
                    className="theme-manager__swatch"
                    style={{ backgroundColor: importPreview.theme.colors.thread }}
                  />
                  <span
                    className="theme-manager__swatch"
                    style={{ backgroundColor: importPreview.theme.colors.threadGold }}
                  />
                </span>
              </span>
              <span className="theme-manager__import-preview-copy">
                <span className="theme-manager__name">
                  {importPreview.theme.name}
                </span>
                <span className="theme-manager__import-preview-meta">
                  {importPreview.input.decorationMode === 'custom'
                    ? 'Custom drawn cloth'
                    : 'Built-in pattern cloth'}
                </span>
              </span>
            </div>
          ) : null}
          <div className="theme-manager__import-actions">
            <button
              type="button"
              className="theme-manager__create-btn"
              disabled={!importPreview?.theme || importBusy}
              onClick={handleCommitImport}
            >
              {importBusy ? 'Importing…' : 'Import & wear'}
            </button>
            <button
              type="button"
              className="theme-manager__link theme-manager__link--soft"
              onClick={handleToggleImport}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="theme-manager__group">
        <h3 className="theme-manager__subheading">Built-in cloths</h3>
        <div className="theme-manager__list">
          {builtInThemes.map((item) => renderCard(item, false))}
        </div>
      </div>

      <div className="theme-manager__group">
        <h3 className="theme-manager__subheading">Your custom cloths</h3>
        {shareFeedback ? (
          <div className="theme-manager__share-banner" role="status">
            <p className="theme-manager__share-copy">
              {shareFeedback.copied
                ? `Copied cloth code for "${shareFeedback.themeName}".`
                : `Cloth code ready for "${shareFeedback.themeName}" — copy below.`}{' '}
              {shareFeedback.droppedPhoto
                ? 'Uploaded background photos stay on your device.'
                : ''}
            </p>
            <div className="theme-manager__code-row">
              <input
                type="text"
                readOnly
                className="theme-manager__code-input"
                aria-label={`Cloth code for ${shareFeedback.themeName}`}
                value={shareFeedback.code}
                onFocus={(event) => event.target.select()}
              />
              <div className="theme-manager__share-actions">
                <button
                  type="button"
                  className="theme-manager__link"
                  onClick={handleCopyShareCode}
                >
                  Copy
                </button>
                <button
                  type="button"
                  className="theme-manager__link theme-manager__link--soft"
                  onClick={() => {
                    uiSounds.playTap();
                    setShareFeedback(null);
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {customThemeList.length === 0 ? (
          <p className="theme-manager__empty">
            No custom cloths yet. Make one with your own colours or a favourite photo.
          </p>
        ) : (
          <div className="theme-manager__list">
            {customThemeList.map((item) => renderCard(item, true))}
          </div>
        )}
      </div>

      <div className="theme-manager__group">
        <h3 className="theme-manager__subheading">Background animation</h3>
        <p className="theme-manager__note">
          Swipe through gentle atmospheres to pair with the current cloth.
        </p>
        <ScrapbookOptionCarousel
          options={[
            { id: 'default', label: 'Cloth default' },
            ...BACKGROUND_ANIMATION_OPTIONS,
          ]}
          value={ambientMotionOverride ?? 'default'}
          onChange={(id) => setAmbientMotionOverride(id === 'default' ? null : id)}
          kind="animation"
          colors={theme.colors}
          ariaLabel="Background animation"
        />
      </div>
    </div>
  );
}
