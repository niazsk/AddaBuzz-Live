// Single source of truth for the Android APK download shown in the app.
//
// The APK is published from `public/addabuzz-live.apk` on the `main` branch
// (Firebase Hosting deliberately does not serve *.apk). The `?v=` query is
// ignored by the raw host but busts stale CDN/browser caches after a rebuild.
export const APK_VERSION = '1.0.4';
export const APK_SIZE_LABEL = '21.87 MB';
export const APK_DOWNLOAD_URL =
  `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=${APK_VERSION}`;
