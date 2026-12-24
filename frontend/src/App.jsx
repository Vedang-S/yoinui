import { useEffect, useState } from 'react';
import { IntroSplash } from './components/IntroSplash.jsx';
import { PwaStatusBanner } from './components/PwaStatusBanner.jsx';
import { SkyAmbient } from './components/SkyAmbient.jsx';
import { SkyBackground } from './components/SkyBackground.jsx';
import { SkyScreen } from './components/SkyScreen.jsx';
import { getSoundSettings } from './db/database.js';
import { useKeepsakeToday } from './hooks/useKeepsakeToday.js';
import { compareMonthKeys } from './lib/keepsakeDate.js';
import { nightHushController } from './lib/nightHushAudio.js';
import { uiSounds } from './lib/uiSounds.js';
import { ThemeProvider } from './themes/ThemeContext.jsx';

function App() {
  const today = useKeepsakeToday();
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [introDone, setIntroDone] = useState(false);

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

    hydrateNightHush();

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

  return (
    <ThemeProvider monthKey={viewedMonthKey}>
      <SkyBackground />
      <SkyAmbient monthKey={viewedMonthKey} today={today} />
      <SkyScreen
        today={today}
        viewedMonthKey={viewedMonthKey}
        onSelectMonth={handleSelectMonth}
        onReturnToToday={() => setSelectedMonthKey(null)}
      />
      {introDone ? <PwaStatusBanner /> : null}
      {!introDone ? <IntroSplash onDone={() => setIntroDone(true)} /> : null}
    </ThemeProvider>
  );
}

export default App;
