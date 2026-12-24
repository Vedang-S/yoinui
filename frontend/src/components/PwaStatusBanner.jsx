import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { getBannerNotice } from '../lib/pwaStatus.js';
import { uiSounds } from '../lib/uiSounds.js';
import './PwaStatusBanner.css';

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

export function PwaStatusBanner() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const isOffline = !isOnline;
  const [dismissedOfflineBanner, setDismissedOfflineBanner] = useState(false);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Quietly ignore SW errors in unsupported private browsing contexts
    },
  });

  useEffect(() => {
    if (!isOffline) {
      queueMicrotask(() => {
        setDismissedOfflineBanner(false);
      });
    }
  }, [isOffline]);

  const notice = getBannerNotice({
    isOffline,
    offlineReady,
    needRefresh,
    dismissedOfflineBanner,
  });

  if (!notice) return null;

  const message =
    notice === 'update'
      ? 'A fresh weave of Yoinui is ready.'
      : notice === 'offline'
        ? 'Offline — your sky stays safely on this device.'
        : 'Yoinui is ready to use offline.';

  const handleDismiss = () => {
    uiSounds.playTap();
    if (notice === 'update') {
      setNeedRefresh(false);
    } else if (notice === 'offline') {
      setDismissedOfflineBanner(true);
    } else {
      setOfflineReady(false);
    }
  };

  const handleUpdate = () => {
    uiSounds.playTap();
    updateServiceWorker(true);
  };

  return (
    <aside className="pwa-banner" role="status" aria-live="polite">
      <p className="pwa-banner__text">{message}</p>
      <div className="pwa-banner__actions">
        {notice === 'update' ? (
          <button
            type="button"
            className="pwa-banner__btn pwa-banner__btn--accent"
            onClick={handleUpdate}
          >
            Update
          </button>
        ) : null}
        <button type="button" className="pwa-banner__btn" onClick={handleDismiss}>
          {notice === 'update' ? 'Later' : 'Got it'}
        </button>
      </div>
    </aside>
  );
}
