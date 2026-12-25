import { useSyncExternalStore } from 'react';
import {
  getPwaInstallSnapshot,
  subscribePwaInstall,
} from '../lib/pwaInstall.js';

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

/**
 * Subscribes to the browser's online/offline status safely across renders.
 *
 * @returns {boolean}
 */
export function useOnlineStatus() {
  return useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
}

/**
 * Subscribes to the app's PWA install availability and standalone display state.
 */
export function usePwaInstallState() {
  return useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    () => SERVER_INSTALL_SNAPSHOT,
  );
}
