import { useState } from 'react';
import { BACKGROUND_ANIMATION_OPTIONS } from '../lib/skyAnimations.js';
import { uiSounds } from '../lib/uiSounds.js';
import { useTheme } from '../themes/useTheme.js';
import { CustomThemeCreator } from './CustomThemeCreator.jsx';
import { ScrapbookOptionCarousel } from './ScrapbookOptionCarousel.jsx';
import './ThemeManager.css';

export function ThemeManager({ viewedDisplayMonth, onError }) {
  const {
    theme,
    availableThemes,
    favouriteThemeId,
    ambientMotionOverride,
    setMonthTheme,
    setFavouriteTheme,
    setAmbientMotionOverride,
    deleteUserTheme,
  } = useTheme();

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState(null);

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
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not remove custom theme.');
    }
  };

  if (creatorOpen) {
    return (
      <CustomThemeCreator
        initialTheme={editingTheme}
        onSaved={() => {
          setCreatorOpen(false);
          setEditingTheme(null);
        }}
        onCancel={() => {
          setCreatorOpen(false);
          setEditingTheme(null);
        }}
      />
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
        </div>
      </div>

      <div className="theme-manager__group">
        <h3 className="theme-manager__subheading">Built-in cloths</h3>
        <div className="theme-manager__list">
          {builtInThemes.map((item) => renderCard(item, false))}
        </div>
      </div>

      <div className="theme-manager__group">
        <h3 className="theme-manager__subheading">Your custom cloths</h3>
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
