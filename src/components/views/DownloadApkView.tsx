import React from 'react';
import { Download, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { APK_DOWNLOAD_URL, APK_SIZE_LABEL } from '../../lib/apkDownload';

/**
 * Minimal invite landing page: only the Android APK download.
 * Opened from the Invite link (`?ref=<code>&download=apk`), so it renders
 * without the app shell, sidebar or any other option.
 */
export const DownloadApkView: React.FC = () => {
  const ref = new URLSearchParams(window.location.search).get('ref') || '';

  return (
    <div className="theme-dark-stage relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#060F10] px-5 py-10 text-white">
      {/* Soft gradient glow background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-emerald-500/25 blur-[120px]" />
        <div className="absolute bottom-[-6rem] right-[-4rem] h-80 w-80 rounded-full bg-sky-500/15 blur-[110px]" />
        <div className="absolute bottom-10 left-[-6rem] h-64 w-64 rounded-full bg-fuchsia-500/10 blur-[100px]" />
      </div>

      <main className="relative w-full max-w-md text-center">
        {/* Logo */}
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] bg-gradient-to-tr from-emerald-500 via-teal-500 to-sky-500 shadow-[0_18px_50px_-12px_rgba(16,185,129,0.55)]">
          <img src="/icon.svg" alt="AddaBuzz Live" className="h-11 w-11" />
        </div>

        <h1 className="mt-5 font-display text-3xl font-black tracking-tight">
          AddaBuzz <span className="text-emerald-400">Live</span>
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          You are invited to join AddaBuzz Live.
          <br />
          Install the Android app and start chatting, going live and sending gifts.
        </p>

        {ref && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3.5 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            <span className="font-mono text-xs font-bold tracking-wider text-emerald-200">
              INVITE {ref}
            </span>
          </div>
        )}

        {/* Badges */}
        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-slate-200">
            <Smartphone className="h-3.5 w-3.5 text-sky-300" />
            Android
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-slate-200">
            APK · {APK_SIZE_LABEL}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-slate-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            Free
          </span>
        </div>

        {/* The one primary action */}
        <a
          href={APK_DOWNLOAD_URL}
          download="AddaBuzzLive.apk"
          className="group mt-8 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-4 text-base font-extrabold text-[#04120D] shadow-[0_18px_45px_-14px_rgba(16,185,129,0.7)] transition-all duration-200 hover:from-emerald-400 hover:to-teal-400 hover:shadow-[0_22px_55px_-12px_rgba(16,185,129,0.85)] active:scale-[0.98]"
        >
          <Download className="h-5 w-5 transition-transform duration-200 group-hover:translate-y-0.5" />
          Download Android APK
        </a>

        {/* সহজ ৩ ধাপের গাইড */}
        <ol className="mt-6 space-y-2.5 text-left">
          {[
            'Download বাটনে চাপ দিন — APK ফাইলটি ফোনে সেভ হবে।',
            'ডাউনলোড শেষে Notification থেকে বা Files → Downloads ফোল্ডার থেকে AddabuzzLive.apk ফাইলটি খুলুন।',
            'Android “Install unknown apps” অনুমতি চাইলে AddaBuzz/ব্রাউজারকে Allow দিন, তারপর Install চাপুন।',
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3.5 py-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[10px] font-black text-emerald-300">
                {i + 1}
              </span>
              <span className="text-[11.5px] leading-relaxed text-slate-300">{step}</span>
            </li>
          ))}
        </ol>

        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
          Direct install · no Play Store needed
        </p>
      </main>
    </div>
  );
};
