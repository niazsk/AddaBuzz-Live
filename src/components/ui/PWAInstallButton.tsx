import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { APK_DOWNLOAD_URL } from '../../lib/apkDownload';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const nativeUpdater =
    typeof window !== 'undefined'
      ? (window as Window & { AddaBuzzApp?: { installUpdate: () => void } }).AddaBuzzApp
      : undefined;
  const inAndroidApp = Boolean(nativeUpdater?.installUpdate);

  const updateTitle = inAndroidApp
    ? 'Update AddaBuzz App (downloads the latest APK from GitHub)'
    : 'Download Android APK (AddaBuzz Live)';

  // Direct APK download button for Android / Web users
  const apkDownloadButton = (
    <a
      href={APK_DOWNLOAD_URL}
      download="AddaBuzzLive.apk"
      aria-label={updateTitle}
      onClick={(e) => {
        if (nativeUpdater?.installUpdate) {
          e.preventDefault();
          // Tell the user what happens next before the native download starts.
          window.alert(
            'Starting update:\n1. The new APK will download.\n2. If asked, allow "Install from AddaBuzz".\n3. Then tap Install.'
          );
          nativeUpdater.installUpdate();
        }
      }}
      className={
        compact
          ? 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-gradient-to-r from-emerald-600/30 to-teal-600/30 border border-emerald-400/40 px-2 py-1.5 text-xs font-semibold text-emerald-300 hover:from-emerald-600/40 hover:to-teal-600/40 transition-all shadow-sm min-[380px]:gap-1.5 min-[380px]:px-2.5'
          : 'w-full h-10 px-3 rounded-xl bg-gradient-to-r from-emerald-600/20 to-teal-600/20 border border-emerald-400/35 hover:from-emerald-600/30 hover:to-teal-600/30 text-emerald-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm'
      }
      title={updateTitle}
    >
      <Download className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
      {inAndroidApp ? (
        // Icon-only under 380px so the header row never collides on narrow,
        // high-density screens with large system fonts.
        <span className="hidden min-[380px]:inline">Update</span>
      ) : (
        <>
          <span className={compact ? 'hidden min-[480px]:inline' : undefined}>
            {compact ? 'Download APK' : 'Download Android APK'}
          </span>
          {compact && <span className="min-[480px]:hidden">APK</span>}
        </>
      )}
    </a>
  );

  if (isInstalled) {
    return (
      <div className={compact ? 'inline-block' : 'w-full'}>
        {apkDownloadButton}
      </div>
    );
  }

  if (isInstallable) {
    return (
      <div className={compact ? 'flex items-center gap-1.5' : 'space-y-2 w-full'}>
        <button
          type="button"
          onClick={() => {
            void install();
          }}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-400/30 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25 transition-colors'
              : 'w-full h-10 px-3 rounded-xl bg-sky-500/12 border border-sky-400/25 hover:bg-sky-500/20 text-sky-200 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors'
          }
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Install' : 'Install AddaBuzz App'}</span>
        </button>
        {apkDownloadButton}
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div className={compact ? 'flex items-center gap-1.5' : 'space-y-2 w-full'}>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={
              compact
                ? 'inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.12] transition-colors'
                : 'w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.09] hover:bg-white/[0.1] text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors'
            }
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0 text-sky-400" />
            <span>{compact ? 'Install' : 'Add to Home Screen'}</span>
          </button>
          {apkDownloadButton}
        </div>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[#111420] border border-white/12 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3
                  id="ios-pwa-title"
                  className="font-display text-base font-bold text-white"
                >
                  Install AddaBuzz Live on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-white">Share</strong> button
                  in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-white">Add</strong> to launch
                  AddaBuzz Live full-screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className={compact ? 'inline-block' : 'w-full'}>
      {apkDownloadButton}
    </div>
  );
};
