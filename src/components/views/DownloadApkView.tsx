import React, { useState } from 'react';
import { APK_DOWNLOAD_URL, APK_SIZE_LABEL, APK_VERSION } from '../../lib/apkDownload';
import { BrandLogo } from '../BrandLogo';

/**
 * Invite / APK download landing page (Style #3: emerald-to-cyan aurora with
 * horizontal 3-column install steps).
 *
 * Opened from an Invite link (`?ref=<code>&download=apk`), so it renders
 * without the app shell. The invite code and APK metadata stay dynamic.
 */
const STEPS: { num: string; text: string }[] = [
  { num: '1', text: 'Tap Download — the APK file is saved to your phone.' },
  { num: '2', text: 'Allow "Install unknown apps" for your browser if Android asks.' },
  { num: '3', text: 'Open the file, finish installing and start your first AddaBuzz room.' },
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
    <div className="relative flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[var(--ds-bg)] px-4 py-7 text-[var(--ds-text)]">
      {/* Aurora background glow */}
      <div
        aria-hidden="true"
        className="ds-aurora pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[520px] -translate-x-1/2 rounded-full opacity-55 blur-3xl"
      />

      <main className="relative z-10 flex w-full max-w-[430px] flex-col items-center text-center">
        {/* App icon + floating badges */}
        <div className="relative mb-5 flex items-center justify-center">
          <div className="relative flex h-24 w-24 items-center justify-center rounded-[28px] border border-emerald-300/35 bg-gradient-to-br from-emerald-400/20 via-teal-400/10 to-cyan-500/15 shadow-[0_0_45px_rgba(16,185,129,0.35)] backdrop-blur-md">
            <span
              aria-hidden="true"
              className="absolute inset-3 rounded-[20px] bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-400 opacity-25 blur-lg"
            />
            <BrandLogo
              className="relative h-[60px] w-[60px] drop-shadow-[0_6px_14px_rgba(56,120,248,0.45)]"
              roundedClassName="rounded-[18px]"
            />
          </div>

          <span className="absolute -left-14 top-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs backdrop-blur-md">
            🎙️
          </span>
          <span className="absolute -right-14 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs backdrop-blur-md">
            🎙️
          </span>
          <span className="absolute -left-16 bottom-1 flex h-8 w-8 items-center justify-center rounded-full border border-rose-300/25 bg-rose-500/15 text-xs backdrop-blur-md">
            ♥
          </span>
          <span className="absolute -right-16 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/25 bg-amber-400/15 text-xs backdrop-blur-md">
            🎁
          </span>
        </div>

        {/* Title & subtitle */}
        <h1 className="text-[34px] font-extrabold leading-tight tracking-tight">
          <span className="text-white">AddaBuzz </span>
          <span className="bg-gradient-to-r from-emerald-300 to-teal-400 bg-clip-text text-transparent">
            Live
          </span>
        </h1>
        <p className="mt-2 max-w-[340px] text-[14px] leading-relaxed text-slate-200/85">
          You are invited to join AddaBuzz Live. Install the Android app and start
          chatting, going live and sending gifts.
        </p>

        {/* Invite code bar */}
        {inviteCode && (
          <div className="mt-5 flex w-full items-center justify-between rounded-2xl border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
            <div className="flex items-center gap-2.5 text-left">
              <span className="text-sm text-emerald-300">✨</span>
              <span className="text-[13px] font-bold tracking-wider text-white sm:text-[14px]">
                INVITE CODE: {inviteCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3.5 py-1.5 text-[11px] font-extrabold tracking-wide text-[#052018] shadow-[0_0_18px_rgba(52,211,153,0.45)] transition active:scale-95"
            >
              {copied ? 'COPIED!' : 'COPY CODE'}
            </button>
          </div>
        )}

        {/* Meta pills */}
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-[12px] text-slate-200/90">
          <span className="rounded-full border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] px-3 py-1 backdrop-blur-md">
            🤖 Android OS
          </span>
          <span className="rounded-full border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] px-3 py-1 backdrop-blur-md">
            ⬇ {APK_SIZE_LABEL}
          </span>
          <span className="rounded-full border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] px-3 py-1 backdrop-blur-md">
            🛡 Verified
          </span>
        </div>

        {/* Primary CTA */}
        <a
          href={APK_DOWNLOAD_URL}
          download="AddaBuzzLive.apk"
          className="mt-5 flex w-full flex-col items-center justify-center rounded-2xl border border-cyan-200/35 bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 px-5 py-3.5 text-[#041b16] shadow-[0_10px_32px_rgba(20,184,166,0.42)] transition hover:brightness-105 active:scale-[0.99]"
        >
          <span className="flex items-center gap-2 text-[17px] font-extrabold tracking-tight">
            <span>⬇</span>
            <span>Download Android APK</span>
          </span>
          <span className="mt-0.5 text-[11px] font-semibold text-[#052e26]/85">
            Official Release • Free Download (v{APK_VERSION})
          </span>
        </a>

        {/* Horizontal 3-column install steps */}
        <section className="mt-5 w-full rounded-3xl border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] p-4 shadow-[var(--ds-shadow-md)] backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-center gap-2 text-[13px] font-bold text-emerald-100">
            <span className="text-emerald-300">◎</span>
            <span>Easy Installation</span>
          </div>

          <div className="relative grid grid-cols-3 gap-2">
            {/* Connector line behind the step circles */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-3.5 h-[2px] bg-gradient-to-r from-emerald-400/50 via-teal-300/60 to-emerald-400/50"
            />
            {STEPS.map((step) => (
              <div key={step.num} className="relative z-10 flex flex-col items-center">
                <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200/60 bg-emerald-400 text-[12px] font-extrabold text-[#042119] shadow-[0_0_14px_rgba(52,211,153,0.65)]">
                  {step.num}
                </div>
                <div className="w-full rounded-2xl border border-[var(--ds-border)] bg-[var(--ds-surface-2)] px-2 py-2.5 text-[10.5px] leading-snug text-[var(--ds-text-2)]">
                  {step.text}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer trust line */}
      <footer className="relative z-10 mt-5 text-center text-[11px] text-[var(--ds-text-muted)]">
        ★ Safe &amp; Secure • Direct Install • No Play Store needed
      </footer>
    </div>
  );
};
