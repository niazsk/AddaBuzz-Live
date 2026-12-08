// Single source of truth for the Android APK download shown in the app.
//
// Firebase Hosting (Spark plan) refuses executable files, so *.apk cannot be
// served from addabuzz-live-usa.web.app. The APK is published from
// `public/addabuzz-live.apk` on the GitHub `main` branch instead; the same URL
// is used by the web buttons and the native Android updater. The `?v=` query
// busts stale CDN/browser caches after a rebuild.
export const APK_VERSION = '1.0.4';
export const APK_SIZE_LABEL = '20.70 MB';
export const APK_DOWNLOAD_URL =
  `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/fix/supabase-conversations-and-presence/public/addabuzz-live.apk?v=${APK_VERSION}-release`;
