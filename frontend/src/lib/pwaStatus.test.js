import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBannerNotice,
  getInstallGuidance,
  isIosSafari,
  isStandaloneDisplayMode,
} from './pwaStatus.js';

test('isStandaloneDisplayMode detects navigator.standalone and display-mode media query', () => {
  assert.equal(isStandaloneDisplayMode(null), false);
  assert.equal(isStandaloneDisplayMode({}), false);
  assert.equal(isStandaloneDisplayMode({ navigator: { standalone: true } }), true);
  assert.equal(
    isStandaloneDisplayMode({
      matchMedia: (q) => ({ matches: q === '(display-mode: standalone)' }),
    }),
    true,
  );
  assert.equal(
    isStandaloneDisplayMode({
      matchMedia: (q) => ({ matches: q === '(display-mode: minimal-ui)' }),
    }),
    true,
  );
  assert.equal(
    isStandaloneDisplayMode({
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    }),
    false,
  );
});

test('isIosSafari distinguishes iOS Safari from iOS Chrome/Firefox and desktop browsers', () => {
  assert.equal(
    isIosSafari(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    ),
    true,
  );
  assert.equal(
    isIosSafari(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
    ),
    false,
  );
  assert.equal(
    isIosSafari(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    ),
    false,
  );
  assert.equal(isIosSafari(''), false);
});

test('getInstallGuidance covers installed, promptable, iOS Safari, and generic browser menu states', () => {
  assert.equal(
    getInstallGuidance({ isStandalone: true, canPromptInstall: true }).state,
    'installed',
  );
  assert.equal(
    getInstallGuidance({ canPromptInstall: true, isIos: false }).state,
    'prompt',
  );
  assert.equal(
    getInstallGuidance({ canPromptInstall: false, isIos: true }).state,
    'ios-manual',
  );
  assert.equal(getInstallGuidance({}).state, 'browser-menu');
});

test('getBannerNotice prioritizes update > offline > install > offline-ready and respects dismissal', () => {
  assert.equal(
    getBannerNotice({
      needRefresh: true,
      isOffline: true,
      canPromptInstall: true,
      offlineReady: true,
    }),
    'update',
  );
  assert.equal(
    getBannerNotice({ isOffline: true, canPromptInstall: true, offlineReady: true }),
    'offline',
  );
  assert.equal(
    getBannerNotice({
      isOffline: true,
      dismissedOfflineBanner: true,
      canPromptInstall: true,
      offlineReady: true,
    }),
    'install',
  );
  assert.equal(
    getBannerNotice({
      isIos: true,
      canPromptInstall: false,
      isStandalone: false,
      installHintDismissed: false,
      offlineReady: true,
    }),
    'install-ios',
  );
  assert.equal(
    getBannerNotice({
      canPromptInstall: true,
      isStandalone: true,
      offlineReady: true,
    }),
    'offline-ready',
  );
  assert.equal(
    getBannerNotice({
      canPromptInstall: true,
      installHintDismissed: true,
      isIos: true,
      offlineReady: true,
    }),
    'offline-ready',
  );
  assert.equal(
    getBannerNotice({ isOffline: true, dismissedOfflineBanner: true }),
    null,
  );
  assert.equal(getBannerNotice({}), null);
});
