// Single source of truth for the Android APK download shown in the app.
//
// Firebase Hosting (Spark plan) refuses executable files, so *.apk cannot be
// served from addabuzz-live-usa.web.app. The APK is published from
// `public/addabuzz-live.apk` on the GitHub `main` branch instead; the same URL
// is used by the web buttons and the native Android updater. The `?v=` query
// busts stale CDN/browser caches after a rebuild.
export const APK_VERSION = '1.0.10';
export const APK_SIZE_LABEL = '22.50 MB';
export const APK_DOWNLOAD_URL =
  `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=${APK_VERSION}-main`;

/**
 * Public web origin used in share/invite links. Inside the Android WebView the
 * page origin is `appassets.androidplatform.net`, which nobody else can open,
 * so invite links must use the deployed web app instead.
 * Override with VITE_PUBLIC_WEB_URL when the web app moves.
 */
const configuredWebUrl =
  typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: Record<string, unknown> }).env?.VITE_PUBLIC_WEB_URL
    : undefined;
export const PUBLIC_WEB_URL =
  (typeof configuredWebUrl === 'string' && configuredWebUrl.trim()
    ? configuredWebUrl.trim().replace(/\/+$/, '')
    : 'https://addabuzz-live-api.vercel.app');
