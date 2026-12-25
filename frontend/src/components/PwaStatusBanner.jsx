import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  getInstallHintDismissed,
  saveInstallHintDismissed,
} from '../db/database.js';
import { useOnlineStatus, usePwaInstallState } from '../hooks/useOnlineStatus.js';
import { promptPwaInstall } from '../lib/pwaInstall.js';
import { getBannerNotice } from '../lib/pwaStatus.js';
import { uiSounds } from '../lib/uiSounds.js';
import './PwaStatusBanner.css';

export function PwaStatusBanner() {
  const isOnline = useOnlineStatus();
  const installState = usePwaInstallState();
  const isOffline = !isOnline;
  const [dismissedOfflineBanner, setDismissedOfflineBanner] = useState(false);
  const [installHintDismissed, setInstallHintDismissed] = useState(true);
  const [installBusy, setInstallBusy] = useState(false);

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
    let cancelled = false;
    getInstallHintDismissed()
      .then((dismissed) => {
        if (!cancelled) {
          setInstallHintDismissed(Boolean(dismissed));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInstallHintDismissed(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
    canPromptInstall: installState.canPromptInstall,
    isStandalone: installState.isStandalone,
    isIos: installState.isIos,
    installHintDismissed,
  });

  if (!notice) return null;

  const message =
    notice === 'update'
      ? 'A fresh weave of Yoinui is ready.'
      : notice === 'offline'
        ? 'Offline — your sky stays safely on this device.'
        : notice === 'install'
          ? 'Keep Yoinui on your home screen for quiet offline launches.'
          : notice === 'install-ios'
            ? 'Keep Yoinui like an app: tap Share, then Add to Home Screen.'
            : 'Yoinui is ready to use offline.';

  const dismissInstallTip = () => {
    setInstallHintDismissed(true);
    saveInstallHintDismissed().catch(() => {
      // Keep dismissed locally for this session
    });
  };

  const handleDismiss = () => {
    uiSounds.playTap();
    if (notice === 'update') {
      setNeedRefresh(false);
    } else if (notice === 'offline') {
      setDismissedOfflineBanner(true);
    } else if (notice === 'install' || notice === 'install-ios') {
      dismissInstallTip();
    } else {
      setOfflineReady(false);
    }
  };

  const handleInstall = async () => {
    uiSounds.playTap();
    setInstallBusy(true);
    try {
      await promptPwaInstall();
    } finally {
      setInstallBusy(false);
      dismissInstallTip();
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
        ) : notice === 'install' ? (
          <button
            type="button"
            className="pwa-banner__btn pwa-banner__btn--accent"
            disabled={installBusy}
            onClick={handleInstall}
          >
            {installBusy ? 'Opening…' : 'Install'}
          </button>
        ) : null}
        <button type="button" className="pwa-banner__btn" onClick={handleDismiss}>
          {notice === 'update' ? 'Later' : notice === 'install' ? 'Not now' : 'Got it'}
        </button>
      </div>
    </aside>
  );
}
