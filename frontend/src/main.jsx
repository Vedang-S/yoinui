import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initPwaInstallCapture } from './lib/pwaInstall.js';
import { getDefaultTheme } from './themes/registry.js';
import { applyThemeToDocument } from './themes/themeSchema.js';

initPwaInstallCapture();
applyThemeToDocument(getDefaultTheme());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
