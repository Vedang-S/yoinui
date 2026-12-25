import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import {
  getFriendsDisplaySettings,
  getKeepsakeSummary,
  getSoundSettings,
  saveFriendsDisplaySettings,
  saveSoundSettings,
} from '../db/database.js';
import { formatCountsSentence } from '../lib/exportFormats.js';
import {
  AMBIENCE_PRESETS,
  clampNightHushVolume,
  DEFAULT_AMBIENCE_ID,
  DEFAULT_NIGHT_HUSH_VOLUME,
  isWebAudioAvailable,
  nightHushController,
} from '../lib/nightHushAudio.js';
import {
  getPwaInstallSnapshot,
  promptPwaInstall,
  subscribePwaInstall,
} from '../lib/pwaInstall.js';
import { getInstallGuidance } from '../lib/pwaStatus.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { BackupPanels } from './BackupSheet.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { ThemeManager } from './ThemeManager.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './SettingsSheet.css';

const SETTINGS_TABS = [
  { id: 'themes', label: 'Themes' },
  { id: 'sound', label: 'Sound' },
  { id: 'friends', label: 'Friends' },
  { id: 'backup', label: 'Backup' },
  { id: 'restore', label: 'Restore' },
  { id: 'export', label: 'Export' },
  { id: 'app', label: 'App' },
];

const SERVER_INSTALL_SNAPSHOT = {
  canPromptInstall: false,
  isStandalone: false,
  isIos: false,
};

function subscribeOnlineStatus(callback) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function getServerOnlineSnapshot() {
  return true;
}

export function SettingsSheet({
  viewedDisplayMonth,
  initialTab = 'themes',
  onFriendsDisplayChange,
  onOpenFriends,
  onReplayWalkthrough,
  onRestored,
  onClose,
}) {
  const uid = useId();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundVolume, setSoundVolume] = useState(DEFAULT_NIGHT_HUSH_VOLUME);
  const [soundAmbience, setSoundAmbience] = useState(DEFAULT_AMBIENCE_ID);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [showFriendsOnCalendar, setShowFriendsOnCalendar] = useState(true);
  const [settingsError, setSettingsError] = useState(null);
  const [installBusy, setInstallBusy] = useState(false);

  const installState = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    () => SERVER_INSTALL_SNAPSHOT,
  );
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const installGuidance = getInstallGuidance(installState);

  const audioAvailable = isWebAudioAvailable();
  const activePreset =
    AMBIENCE_PRESETS.find((preset) => preset.id === soundAmbience) ?? AMBIENCE_PRESETS[0];

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [counts, sound, friendsDisplay] = await Promise.all([
          getKeepsakeSummary(),
          getSoundSettings(),
          getFriendsDisplaySettings(),
        ]);
        if (cancelled) return;
        setSummary(counts);
        setSummaryError(null);
        setSoundEnabled(sound.enabled);
        setSoundVolume(sound.volume);
        setSoundAmbience(sound.ambience ?? DEFAULT_AMBIENCE_ID);
        setSfxEnabled(sound.sfxEnabled);
        setShowFriendsOnCalendar(friendsDisplay.showOnCalendar);
        uiSounds.setEnabled(sound.sfxEnabled);
      } catch (err) {
        if (!cancelled) {
          setSummaryError(
            err instanceof Error ? err.message : 'Unable to read local sky settings.',
          );
        }
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshSummary = async () => {
    try {
      const next = await getKeepsakeSummary();
      setSummary(next);
      setSummaryError(null);
    } catch {
      // Keep prior counts cleanly
    }
  };

  const handleTabKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (index + delta + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    const nextId = SETTINGS_TABS[nextIdx].id;
    uiSounds.playTap();
    setActiveTab(nextId);
    document.getElementById(`${uid}-tab-${nextId}`)?.focus();
  };

  const handleToggleSound = () => {
    const nextEnabled = !soundEnabled;
    const nextVol = clampNightHushVolume(soundVolume);
    setSoundEnabled(nextEnabled);
    setSettingsError(null);

    if (nextEnabled) {
      nightHushController.start(nextVol, soundAmbience);
    } else {
      nightHushController.stop();
    }

    saveSoundSettings({
      enabled: nextEnabled,
      volume: nextVol,
      sfxEnabled,
      ambience: soundAmbience,
    }).catch((err) => {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save sound preference.',
      );
    });
  };

  const handleSelectAmbience = (presetId) => {
    const nextVol = clampNightHushVolume(soundVolume);
    uiSounds.playTap();
    setSoundAmbience(presetId);
    setSoundEnabled(true);
    setSettingsError(null);

    nightHushController.start(nextVol, presetId);

    saveSoundSettings({
      enabled: true,
      volume: nextVol,
      sfxEnabled,
      ambience: presetId,
    }).catch((err) => {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save sound preference.',
      );
    });
  };

  const handleToggleSfx = () => {
    const nextSfx = !sfxEnabled;
    setSfxEnabled(nextSfx);
    setSettingsError(null);
    uiSounds.setEnabled(nextSfx);
    if (nextSfx) {
      uiSounds.playTap();
    }
    saveSoundSettings({
      enabled: soundEnabled,
      volume: clampNightHushVolume(soundVolume),
      sfxEnabled: nextSfx,
      ambience: soundAmbience,
    }).catch((err) => {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save sound preference.',
      );
    });
  };

  const handleVolumeChange = (event) => {
    const nextVol = clampNightHushVolume(Number(event.target.value));
    setSoundVolume(nextVol);
    if (soundEnabled) {
      nightHushController.setVolume(nextVol);
    }
  };

  const handleVolumeCommit = () => {
    saveSoundSettings({
      enabled: soundEnabled,
      volume: clampNightHushVolume(soundVolume),
      sfxEnabled,
      ambience: soundAmbience,
    }).catch(() => {
      // Keep live volume applied cleanly
    });
  };

  const handleToggleFriendsOnCalendar = () => {
    const next = !showFriendsOnCalendar;
    uiSounds.playTap();
    setShowFriendsOnCalendar(next);
    setSettingsError(null);
    onFriendsDisplayChange?.(next);
    saveFriendsDisplaySettings({ showOnCalendar: next }).catch((err) => {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save friends sky preference.',
      );
    });
  };

  const handleInstallClick = async () => {
    uiSounds.playTap();
    setInstallBusy(true);
    try {
      await promptPwaInstall();
    } finally {
      setInstallBusy(false);
    }
  };

  return (
    <UnrollSheet ariaLabel="Settings" onClose={onClose}>
      <div className="settings-sheet">
        <div className="settings-sheet__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={43} />
        </div>

        <header className="settings-sheet__header">
          <h2 className="settings-sheet__title">Settings</h2>
          <RoughStroke variant="underline" seed={67} width={142} height={13} />
          <p className="settings-sheet__subtitle" role="status">
            {summaryLoading
              ? 'Counting stitched stars…'
              : summaryError
                ? summaryError
                : formatCountsSentence(summary ?? { entryCount: 0, mediaCount: 0 })}
          </p>
        </header>

        <div className="settings-sheet__tabs" role="tablist" aria-label="Settings sections">
          {SETTINGS_TABS.map((tab, index) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${uid}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${uid}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                className={
                  selected
                    ? 'settings-sheet__tab settings-sheet__tab--active'
                    : 'settings-sheet__tab'
                }
                onClick={() => {
                  uiSounds.playTap();
                  setActiveTab(tab.id);
                }}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span>{tab.label}</span>
                {selected ? (
                  <RoughStroke
                    variant="small-underline"
                    seed={101 + index * 7}
                    width={46}
                    height={7}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {activeTab === 'themes' ? (
          <section
            id={`${uid}-panel-themes`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-themes`}
            className="settings-sheet__panel"
          >
            <ThemeManager
              viewedDisplayMonth={viewedDisplayMonth}
              onError={setSettingsError}
            />
            {settingsError ? (
              <p className="settings-sheet__error" role="alert">
                {settingsError}
              </p>
            ) : null}
          </section>
        ) : activeTab === 'sound' ? (
          <section
            id={`${uid}-panel-sound`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-sound`}
            className="settings-sheet__panel"
          >
            <div className="settings-sheet__group">
              <div className="settings-sheet__sound-row">
                <div className="settings-sheet__sound-copy">
                  <h3 className="settings-sheet__section-title">Ambient soundscape</h3>
                  <p className="settings-sheet__note">
                    {activePreset.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  aria-label="Ambient soundscape"
                  disabled={!audioAvailable}
                  className={
                    soundEnabled
                      ? 'settings-sheet__switch settings-sheet__switch--on'
                      : 'settings-sheet__switch'
                  }
                  onClick={handleToggleSound}
                >
                  <span className="settings-sheet__switch-knob" aria-hidden="true" />
                </button>
              </div>

              {!audioAvailable ? (
                <p className="settings-sheet__note">
                  Ambient sound requires browser Web Audio support.
                </p>
              ) : (
                <>
                  <div
                    className="settings-sheet__ambience-grid"
                    role="radiogroup"
                    aria-label="Background ambience"
                  >
                    {AMBIENCE_PRESETS.map((preset) => {
                      const active = preset.id === soundAmbience;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={
                            active
                              ? 'settings-sheet__ambience-card settings-sheet__ambience-card--active'
                              : 'settings-sheet__ambience-card'
                          }
                          onClick={() => handleSelectAmbience(preset.id)}
                        >
                          <span className="settings-sheet__ambience-title">
                            {preset.label}
                          </span>
                          <span className="settings-sheet__ambience-desc">
                            {preset.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="settings-sheet__volume">
                    <label
                      htmlFor={`${uid}-volume`}
                      className="settings-sheet__volume-label"
                    >
                      <span>Volume</span>
                      <span>{Math.round(soundVolume * 100)}%</span>
                    </label>
                    <input
                      id={`${uid}-volume`}
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      className="settings-sheet__slider"
                      aria-label="Ambient soundscape volume"
                      value={soundVolume}
                      onChange={handleVolumeChange}
                      onMouseUp={handleVolumeCommit}
                      onTouchEnd={handleVolumeCommit}
                      onKeyUp={handleVolumeCommit}
                    />
                  </div>
                </>
              )}

              <div className="settings-sheet__divider" aria-hidden="true" />

              <div className="settings-sheet__sound-row">
                <div className="settings-sheet__sound-copy">
                  <h3 className="settings-sheet__section-title">Button &amp; stitch sounds</h3>
                  <p className="settings-sheet__note">
                    Soft cloth taps and a thread chime when stitching a star.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sfxEnabled}
                  aria-label="Button and stitch sounds"
                  disabled={!audioAvailable}
                  className={
                    sfxEnabled
                      ? 'settings-sheet__switch settings-sheet__switch--on'
                      : 'settings-sheet__switch'
                  }
                  onClick={handleToggleSfx}
                >
                  <span className="settings-sheet__switch-knob" aria-hidden="true" />
                </button>
              </div>
            </div>

            {settingsError ? (
              <p className="settings-sheet__error" role="alert">
                {settingsError}
              </p>
            ) : null}
          </section>
        ) : activeTab === 'friends' ? (
          <section
            id={`${uid}-panel-friends`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-friends`}
            className="settings-sheet__panel"
          >
            <div className="settings-sheet__group">
              <div className="settings-sheet__sound-row">
                <div className="settings-sheet__sound-copy">
                  <h3 className="settings-sheet__section-title">
                    Show friends&apos; stars on my sky
                  </h3>
                  <p className="settings-sheet__note">
                    Display quiet marks from friends on shared dates in your monthly sky.
                    Turn this off anytime to see only your own stars.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showFriendsOnCalendar}
                  aria-label="Show friends' stars on my sky"
                  className={
                    showFriendsOnCalendar
                      ? 'settings-sheet__switch settings-sheet__switch--on'
                      : 'settings-sheet__switch'
                  }
                  onClick={handleToggleFriendsOnCalendar}
                >
                  <span className="settings-sheet__switch-knob" aria-hidden="true" />
                </button>
              </div>

              <div className="settings-sheet__divider" aria-hidden="true" />

              <p className="settings-sheet__note">
                Pair with friends using private codes (like SKY-4H8K) and choose which
                days to share. Nothing leaves your device unless you switch sharing on.
              </p>

              {onOpenFriends ? (
                <button
                  type="button"
                  className="settings-sheet__install-btn"
                  onClick={() => {
                    uiSounds.playTap();
                    onOpenFriends();
                  }}
                >
                  Open Friends
                </button>
              ) : null}
            </div>

            {settingsError ? (
              <p className="settings-sheet__error" role="alert">
                {settingsError}
              </p>
            ) : null}
          </section>
        ) : activeTab === 'app' ? (
          <section
            id={`${uid}-panel-app`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-app`}
            className="settings-sheet__panel"
          >
            <div className="settings-sheet__group">
              <div className="settings-sheet__group-head">
                <h3 className="settings-sheet__section-title">
                  {installGuidance.title}
                </h3>
                <p className="settings-sheet__note">{installGuidance.detail}</p>
              </div>

              {installGuidance.state === 'prompt' ? (
                <button
                  type="button"
                  className="settings-sheet__install-btn"
                  disabled={installBusy}
                  onClick={handleInstallClick}
                >
                  {installBusy ? 'Opening install prompt…' : 'Install Yoinui'}
                </button>
              ) : installGuidance.state === 'installed' ? (
                <p className="settings-sheet__status-pill" role="status">
                  Standalone app active
                </p>
              ) : null}

              <div className="settings-sheet__divider" aria-hidden="true" />

              <div className="settings-sheet__group-head">
                <h3 className="settings-sheet__section-title">
                  {isOnline ? 'Online & cached offline' : 'Working offline'}
                </h3>
                <p className="settings-sheet__note">
                  {isOnline
                    ? 'Yoinui stays saved on this device so you can open your sky and stitch stars even in airplane mode.'
                    : 'No internet connection right now. Every star, photo, voice note, sketch, and custom cloth still saves safely on this device.'}
                </p>
              </div>

              {onReplayWalkthrough ? (
                <>
                  <div className="settings-sheet__divider" aria-hidden="true" />
                  <div className="settings-sheet__group-head">
                    <h3 className="settings-sheet__section-title">Quick guide</h3>
                    <p className="settings-sheet__note">
                      Take a brief four-card look at saving stars, drifting through
                      months, custom cloths, and local privacy.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="settings-sheet__install-btn"
                    onClick={() => {
                      uiSounds.playTap();
                      onClose();
                      onReplayWalkthrough();
                    }}
                  >
                    Replay quick guide
                  </button>
                </>
              ) : null}
            </div>
          </section>
        ) : (
          <BackupPanels
            activeTab={activeTab}
            onRestored={onRestored}
            summary={summary}
            onRefreshSummary={refreshSummary}
            panelIdPrefix={uid}
          />
        )}
      </div>
    </UnrollSheet>
  );
}
