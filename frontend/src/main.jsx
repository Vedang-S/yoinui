import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initPwaInstallCapture } from './lib/pwaInstall.js';
import { getDefaultTheme } from './themes/registry.js';
import { applyThemeToDocument } from './themes/themeSchema.js';

const PRELOAD_RELOAD_KEY = 'yoinui:preload-reload-at';
const PRELOAD_RELOAD_COOLDOWN_MS = 15000;

window.addEventListener('vite:preloadError', (event) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0);
    if (Number.isFinite(last) && now - last < PRELOAD_RELOAD_COOLDOWN_MS) {
      return;
    }
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
    event.preventDefault();
    window.location.reload();
  } catch {
    // Let the SheetErrorBoundary handle recovery if sessionStorage is blocked
  }
});

initPwaInstallCapture();
applyThemeToDocument(getDefaultTheme());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
