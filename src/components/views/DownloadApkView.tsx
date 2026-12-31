import React, { useState } from 'react';
import { APK_DOWNLOAD_URL, APK_SIZE_LABEL, APK_VERSION } from '../../lib/apkDownload';
import { BrandLogo } from '../BrandLogo';

/**
 * Invite / APK download landing page (neon dark stage, matching the approved
 * brand artwork). Opened from an Invite link (`?ref=<code>&download=apk`), so it
 * renders without the app shell. The invite code and APK metadata stay dynamic.
 *
 * `theme-dark-stage` pins the page to the dark palette in both app themes.
 */
const STEPS: { num: string; text: string; tone: string }[] = [
  {
    num: '1',
    text: 'Tap Download — the APK file is saved to your phone.',
    tone: 'from-violet-500 to-fuchsia-500',
  },
  {
    num: '2',
    text: 'Allow "Install unknown apps" for your browser if Android asks.',
    tone: 'from-sky-400 to-cyan-400',
  },
  {
    num: '3',
    text: 'Open the file, finish installing and start your first AddaBuzz room.',
    tone: 'from-emerald-400 to-teal-400',
  },
];

export const DownloadApkView: React.FC = () => {
  const inviteCode = new URLSearchParams(window.location.search).get('ref') || '';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="theme-dark-stage relative flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#070B14] px-4 pt-[calc(var(--safe-top)+1.75rem)] pb-[calc(var(--safe-bottom)+1.75rem)] text-[var(--text-primary)]">
      {/* Neon aurora background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[560px] -translate-x-1/2 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="absolute right-[-120px] top-24 h-[300px] w-[320px] rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="absolute left-[-120px] top-40 h-[300px] w-[320px] rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/2 h-[260px] w-[620px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
        <span className="absolute left-[12%] top-24 text-[10px] text-amber-200">✦</span>
        <span className="absolute right-[18%] top-16 text-[8px] text-cyan-200">✦</span>
        <span className="absolute left-[22%] top-56 text-[7px] text-fuchsia-200">✦</span>
        <span className="absolute right-[10%] top-48 text-[9px] text-violet-200">✦</span>
      </div>

      <main className="relative z-10 flex w-full max-w-[430px] flex-col items-center text-center">
        {/* App logo + floating badges */}
        <div className="relative mb-5 flex items-center justify-center">
          <div className="relative flex h-28 w-28 items-center justify-center rounded-[30px] border border-violet-300/30 bg-[#0B1024]/70 shadow-[0_0_50px_rgba(139,92,246,0.45)] backdrop-blur-md">
            <BrandLogo className="h-[84px] w-[84px]" roundedClassName="rounded-[26px]" />
          </div>
          <span className="absolute -left-12 top-1 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm backdrop-blur-md">🎤</span>
          <span className="absolute -right-12 top-0 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm backdrop-blur-md">🎁</span>
          <span className="absolute -left-14 bottom-2 flex h-8 w-8 items-center justify-center rounded-full border border-rose-300/25 bg-rose-500/15 text-xs backdrop-blur-md">♥</span>
          <span className="absolute -right-14 bottom-1 flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/25 bg-amber-400/15 text-xs backdrop-blur-md">♪</span>
        </div>

        {/* Title */}
        <h1 className="flex flex-wrap items-center justify-center gap-2 text-[36px] font-extrabold leading-tight tracking-tight sm:text-[40px]">
          <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
            AddaBuzz
          </span>
          <span className="rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-3 py-0.5 text-[26px] font-extrabold text-[var(--text-primary)] shadow-[0_8px_24px_-8px_rgba(244,63,94,0.9)] sm:text-[30px]">
            Live
          </span>
        </h1>
        <p className="mt-3 max-w-[340px] text-[14px] leading-relaxed text-slate-300">
          You are invited to join AddaBuzz Live. Install the Android app and start
          chatting, going live and sending gifts.
        </p>

        {/* Feature chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11.5px] font-semibold text-slate-200">
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">🎤 Music Room</span>
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">🔥 Chat &amp; Fun Room</span>
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">🎁 Top Gift: Diamond Star</span>
        </div>

        {/* Invite code bar */}
        {inviteCode && (
          <div className="mt-5 flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-cyan-400/45 bg-[#0B1220]/80 px-4 py-2.5 shadow-[0_0_28px_rgba(34,211,238,0.28)] backdrop-blur-xl">
            <div className="flex min-w-0 items-center gap-2 text-left">
              <span className="shrink-0 text-sm text-amber-300">✨</span>
              <span className="truncate text-[15px] font-extrabold tracking-wide text-[var(--text-primary)]">
                INVITE CODE: {inviteCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 px-3.5 py-1.5 text-[11px] font-extrabold tracking-wide text-[#04211F] shadow-[0_0_18px_rgba(34,211,238,0.45)] transition active:scale-95"
            >
              {copied ? 'COPIED!' : 'COPY CODE'}
            </button>
          </div>
        )}

        {/* Meta pills */}
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-[12px] font-medium text-slate-300">
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">🤖 Android OS</span>
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">⬇ {APK_SIZE_LABEL}</span>
          <span className="rounded-full border border-white/10 bg-[var(--bg-surface)]/0.06 px-3 py-1 backdrop-blur-md">🛡 Verified Secure</span>
        </div>

        {/* Primary CTA */}
        <a
          href={APK_DOWNLOAD_URL}
          download="AddaBuzzLive.apk"
          className="mt-5 flex w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-5 py-4 text-[#03251F] shadow-[0_16px_44px_-16px_rgba(20,184,166,0.9)] transition hover:brightness-105 active:scale-[0.99]"
        >
          <span className="flex items-center gap-2 text-[18px] font-extrabold tracking-tight">
            <span>⬇</span>
            <span>Download Android APK</span>
          </span>
        </a>
        <p className="mt-2 text-[12px] font-medium text-slate-400">
          Official Release • Free Download (v{APK_VERSION})
        </p>

        {/* Install steps */}
        <section className="mt-5 w-full rounded-3xl border border-white/10 bg-white/[0.045] p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-center gap-2 text-[13px] font-bold text-emerald-200">
            <span className="text-emerald-300">⚙</span>
            <span>Easy Installation</span>
          </div>

          <div className="relative grid grid-cols-3 gap-2">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-3.5 h-[2px] bg-gradient-to-r from-violet-400/60 via-cyan-300/70 to-emerald-400/60"
            />
            {STEPS.map((step) => (
              <div key={step.num} className="relative z-10 flex flex-col items-center">
                <div
                  className={`mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br ${step.tone} text-[12px] font-extrabold text-[#04121A] shadow-[0_0_14px_rgba(56,189,248,0.5)]`}
                >
                  {step.num}
                </div>
                <div className="w-full rounded-2xl border border-white/10 bg-white/[0.05] px-2 py-2.5 text-[10.5px] leading-snug text-slate-300">
                  {step.text}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 mt-5 text-center text-[11px] text-slate-400">
        ★ Safe &amp; Secure • Direct Install • No Play Store needed
      </footer>
    </div>
  );
};
