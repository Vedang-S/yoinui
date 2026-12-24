import { isIosSafari, isStandaloneDisplayMode } from './pwaStatus.js';

let deferredPrompt = null;
let installed = false;
let initialized = false;
const listeners = new Set();

function notify() {
  for (const cb of listeners) {
    cb();
  }
}

function initListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  installed = isStandaloneDisplayMode(window);

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installed = true;
    notify();
  });
}

let cachedSnapshot = {
  canPromptInstall: false,
  isStandalone: false,
  isIos: false,
};

function computeSnapshot() {
  const canPromptInstall = Boolean(deferredPrompt);
  const isStandalone =
    installed || (typeof window !== 'undefined' && isStandaloneDisplayMode(window));
  const isIos =
    typeof navigator !== 'undefined' ? isIosSafari(navigator.userAgent) : false;

  if (
    cachedSnapshot.canPromptInstall === canPromptInstall &&
    cachedSnapshot.isStandalone === isStandalone &&
    cachedSnapshot.isIos === isIos
  ) {
    return cachedSnapshot;
  }

  cachedSnapshot = { canPromptInstall, isStandalone, isIos };
  return cachedSnapshot;
}

export function initPwaInstallCapture() {
  initListeners();
}

export function subscribePwaInstall(listener) {
  initListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPwaInstallSnapshot() {
  initListeners();
  return computeSnapshot();
}

export async function promptPwaInstall() {
  initListeners();
  if (!deferredPrompt) return { outcome: 'unavailable' };

  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notify();

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice?.outcome === 'accepted') {
      installed = true;
      notify();
    }
    return { outcome: choice?.outcome ?? 'dismissed' };
  } catch {
    return { outcome: 'dismissed' };
  }
}

if (typeof window !== 'undefined') {
  initListeners();
}
