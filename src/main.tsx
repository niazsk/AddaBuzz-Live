import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { DownloadApkView } from './components/views/DownloadApkView.tsx';
import './index.css';
import './styles/design-system.css';
import './styles/light-theme.css';
import { ThemeProvider } from './context/ThemeContext';

// The Android APK exposes the AddaBuzzApp bridge and draws edge-to-edge, where
// env(safe-area-inset-top) can be 0. Mark the document so CSS can apply a
// status-bar fallback (see html.in-webview in index.css).
if (typeof window !== 'undefined') {
  const isAndroidWebView =
    Boolean((window as { AddaBuzzApp?: unknown }).AddaBuzzApp) ||
    /Android.*;\s*wv\)/i.test(navigator.userAgent);
  if (isAndroidWebView) document.documentElement.classList.add('in-webview');
}

// Invite links (`?ref=<code>&download=apk`) open the dedicated, minimal APK
// download page instead of the app shell.
const isApkDownloadPage =
  new URLSearchParams(location.search).get('download') === 'apk' ||
  /\/download\/?$/.test(location.pathname);

if (location.hostname !== 'appassets.androidplatform.net') {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal) {
    // Local dev: never register SW; clear any stale SW/caches so localhost always shows fresh Vite output.
    void navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
    void window.caches?.keys().then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))));
  } else {
    import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
  }
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    {isApkDownloadPage ? <DownloadApkView /> : <App />}
  </ThemeProvider>
);
