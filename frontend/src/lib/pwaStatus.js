/**
 * Pure PWA status and install-guidance helpers (safe in both browser & Node tests).
 */

/**
 * Checks whether the app is currently running as an installed standalone PWA.
 *
 * @param {Window | null | undefined} win
 * @returns {boolean}
 */
export function isStandaloneDisplayMode(win) {
  if (!win) return false;
  if (win.navigator?.standalone === true) return true;
  if (typeof win.matchMedia === 'function') {
    if (win.matchMedia('(display-mode: standalone)')?.matches) return true;
    if (win.matchMedia('(display-mode: minimal-ui)')?.matches) return true;
  }
  return false;
}

/**
 * Detects Safari on iOS/iPadOS so we can provide gentle manual Add-to-Home-Screen steps.
 *
 * @param {string | null | undefined} userAgent
 * @returns {boolean}
 */
export function isIosSafari(userAgent) {
  if (typeof userAgent !== 'string' || !userAgent) return false;
  const ua = userAgent.toLowerCase();
  const isIosDevice = /iphone|ipad|ipod/.test(ua);
  const isOtherBrowser = /crios|fxios|edgios|opios/.test(ua);
  const isSafari = /safari/.test(ua) && !isOtherBrowser;
  return isIosDevice && isSafari;
}

/**
 * Returns calm, device-appropriate installation guidance for Settings → App.
 *
 * @param {{ canPromptInstall?: boolean, isStandalone?: boolean, isIos?: boolean }} state
 */
export function getInstallGuidance({
  canPromptInstall = false,
  isStandalone = false,
  isIos = false,
} = {}) {
  if (isStandalone) {
    return {
      state: 'installed',
      title: 'Installed on this device',
      detail:
        'Yoinui opens directly to your cloth sky and keeps working without an internet connection.',
    };
  }

  if (canPromptInstall) {
    return {
      state: 'prompt',
      title: 'Add Yoinui to your home screen',
      detail:
        'Install it for full-screen quiet launches and instant offline access to every star.',
    };
  }

  if (isIos) {
    return {
      state: 'ios-manual',
      title: 'Add Yoinui on iPhone or iPad',
      detail:
        'Tap the Share button in Safari, then choose "Add to Home Screen" to keep Yoinui offline like an app.',
    };
  }

  return {
    state: 'browser-menu',
    title: 'Install from your browser menu',
    detail:
      'Open your browser menu and choose "Install app" or "Add to Home Screen" whenever you like.',
  };
}

/**
 * Picks the single highest-priority quiet banner notice, or null when nothing needs showing.
 * Priority: update ready > offline > install > ios install tip > first-time offline-ready confirmation.
 *
 * @param {{
 *   isOffline?: boolean,
 *   offlineReady?: boolean,
 *   needRefresh?: boolean,
 *   dismissedOfflineBanner?: boolean,
 *   canPromptInstall?: boolean,
 *   isStandalone?: boolean,
 *   isIos?: boolean,
 *   installHintDismissed?: boolean,
 * }} state
 * @returns {'update' | 'offline' | 'install' | 'install-ios' | 'offline-ready' | null}
 */
export function getBannerNotice({
  isOffline = false,
  offlineReady = false,
  needRefresh = false,
  dismissedOfflineBanner = false,
  canPromptInstall = false,
  isStandalone = false,
  isIos = false,
  installHintDismissed = false,
} = {}) {
  if (needRefresh) return 'update';
  if (isOffline && !dismissedOfflineBanner) return 'offline';
  if (!isStandalone && !installHintDismissed && canPromptInstall) return 'install';
  if (!isStandalone && !installHintDismissed && isIos) return 'install-ios';
  if (offlineReady) return 'offline-ready';
  return null;
}
