import { useEffect } from 'react';

/**
 * Keeps the screen awake while `active` is true (an active live room).
 *
 * - Android APK: the AddaBuzzApp bridge sets WindowManager's
 *   FLAG_KEEP_SCREEN_ON on the activity window (cleared on pause/destroy).
 * - Web / PWA: the Screen Wake Lock API, re-acquired when the page becomes
 *   visible again and released when it is hidden.
 * - Unsupported browsers fail silently.
 *
 * Scope: only the live room mounts this hook; home, menus and profile
 * screens keep normal screen-sleep behavior.
 */
interface AddaBuzzBridge {
  setKeepScreenOn?: (on: boolean) => void;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface WakeLockNavigator {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const bridge = (window as Window & { AddaBuzzApp?: AddaBuzzBridge }).AddaBuzzApp;

    const setNative = (on: boolean) => {
      try {
        bridge?.setKeepScreenOn?.(on);
      } catch {
        // Older APK without the bridge method - the web lock still applies.
      }
    };

    const acquire = () => {
      setNative(true);
      const wakeLock = (navigator as Navigator & WakeLockNavigator).wakeLock;
      if (!wakeLock) return;
      void wakeLock
        .request('screen')
        .then((s) => {
          if (disposed) {
            void s.release().catch(() => undefined);
            return;
          }
          sentinel = s;
        })
        .catch(() => undefined);
    };

    const release = () => {
      setNative(false);
      const s = sentinel;
      sentinel = null;
      if (s && !s.released) void s.release().catch(() => undefined);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
      else release();
    };

    acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [active]);
}
