import { lazy, Suspense, useEffect, useState } from 'react';
import { IntroSplash } from './components/IntroSplash.jsx';
import { PwaStatusBanner } from './components/PwaStatusBanner.jsx';
import { SkyAmbient } from './components/SkyAmbient.jsx';
import { SkyBackground } from './components/SkyBackground.jsx';
import { SkyScreen } from './components/SkyScreen.jsx';
import {
  getKeepsakeSummary,
  getSoundSettings,
  getWalkthroughSeen,
  saveSwipeHintDismissed,
  saveWalkthroughSeen,
} from './db/database.js';
import { useKeepsakeToday } from './hooks/useKeepsakeToday.js';
import { compareMonthKeys } from './lib/keepsakeDate.js';
import { nightHushController } from './lib/nightHushAudio.js';
import { uiSounds } from './lib/uiSounds.js';
import { ThemeProvider } from './themes/ThemeContext.jsx';

const WalkthroughModal = lazy(() =>
  import('./components/WalkthroughModal.jsx').then((mod) => ({
    default: mod.WalkthroughModal,
  })),
);

function App() {
  const today = useKeepsakeToday();
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [introDone, setIntroDone] = useState(false);
  const [pendingFirstRunWalkthrough, setPendingFirstRunWalkthrough] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let detachGesture = null;

    async function hydrateNightHush() {
      try {
        const sound = await getSoundSettings();
        if (cancelled) return;
        uiSounds.setEnabled(sound.sfxEnabled);
        if (!sound.enabled) return;

        const startOnFirstGesture = () => {
          detachGesture?.();
          detachGesture = null;
          if (!cancelled) {
            nightHushController.start(sound.volume, sound.ambience);
          }
        };

        window.addEventListener('pointerdown', startOnFirstGesture, { once: true });
        window.addEventListener('keydown', startOnFirstGesture, { once: true });
        detachGesture = () => {
          window.removeEventListener('pointerdown', startOnFirstGesture);
          window.removeEventListener('keydown', startOnFirstGesture);
        };
      } catch {
        // Sound stays quietly off if settings cannot be read
      }
    }

    async function hydrateWalkthrough() {
      try {
        const [seen, summary] = await Promise.all([
          getWalkthroughSeen(),
          getKeepsakeSummary(),
        ]);
        if (cancelled || seen) return;
        if (summary.entryCount === 0) {
          setPendingFirstRunWalkthrough(true);
        } else {
          saveWalkthroughSeen().catch(() => {});
        }
      } catch {
        // Never block the sky if walkthrough state cannot be read
      }
    }

    hydrateNightHush();
    hydrateWalkthrough();

    return () => {
      cancelled = true;
      detachGesture?.();
      nightHushController.stop();
    };
  }, []);

  const viewedMonthKey =
    selectedMonthKey && compareMonthKeys(selectedMonthKey, today.monthKey) <= 0
      ? selectedMonthKey
      : today.monthKey;

  const handleSelectMonth = (nextMonthKey) => {
    setSelectedMonthKey(nextMonthKey === today.monthKey ? null : nextMonthKey);
  };

  const showWalkthrough =
    walkthroughOpen || (introDone && pendingFirstRunWalkthrough);

  const handleCloseWalkthrough = () => {
    setWalkthroughOpen(false);
    setPendingFirstRunWalkthrough(false);
    saveWalkthroughSeen().catch(() => {});
    saveSwipeHintDismissed().catch(() => {});
  };

  return (
    <ThemeProvider monthKey={viewedMonthKey}>
      <SkyBackground />
      <SkyAmbient monthKey={viewedMonthKey} today={today} />
      <SkyScreen
        today={today}
        viewedMonthKey={viewedMonthKey}
        onSelectMonth={handleSelectMonth}
        onReturnToToday={() => setSelectedMonthKey(null)}
        onReplayWalkthrough={() => setWalkthroughOpen(true)}
      />
      {introDone && !showWalkthrough ? <PwaStatusBanner /> : null}
      {showWalkthrough ? (
        <Suspense fallback={null}>
          <WalkthroughModal onClose={handleCloseWalkthrough} />
        </Suspense>
      ) : null}
      {!introDone ? <IntroSplash onDone={() => setIntroDone(true)} /> : null}
    </ThemeProvider>
  );
}

export default App;
