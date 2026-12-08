import React from 'react';
import { Mic, Radio, Sparkles } from 'lucide-react';

/**
 * Home hero banner: neon AddaBuzz LIVE wordmark, tagline and feature chips.
 * Pure CSS (no image asset), responsive from phone to desktop.
 */
export const HomeBanner: React.FC = () => (
  <section className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-[linear-gradient(120deg,#101a3a_0%,#241147_52%,#3a0f45_100%)] px-5 py-6 sm:px-8 sm:py-8">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute -left-16 -top-20 h-56 w-56 rounded-full bg-sky-500/25 blur-[80px]" />
      <div className="absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-fuchsia-500/25 blur-[90px]" />
      <div className="absolute right-16 top-6 h-24 w-24 rounded-full bg-amber-400/15 blur-[50px]" />
    </div>

    <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/10 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-200">
        <Sparkles className="h-3.5 w-3.5" />
        <span className="pr-1">Live now</span>
      </span>

      <h1 className="font-display text-3xl font-black leading-none sm:text-5xl">
        <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300 bg-clip-text text-transparent drop-shadow-[0_0_16px_rgba(251,191,36,0.45)]">
          AddaBuzz
        </span>
        <span className="ml-2 bg-gradient-to-r from-fuchsia-400 to-pink-400 bg-clip-text text-transparent drop-shadow-[0_0_16px_rgba(232,121,249,0.5)]">
          LIVE
        </span>
      </h1>

      <p className="max-w-md text-sm font-semibold text-white sm:text-lg">
        Voice Chat, Live Rooms &amp; Hangouts
      </p>
      <p className="-mt-2 text-[11.5px] text-slate-300 sm:text-sm">
        Connect, Chat &amp; Share Your Moments!
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
        {[
          { icon: Mic, label: '8-seat rooms' },
          { icon: Radio, label: 'Live audio & video' },
          { icon: Sparkles, label: 'Gifts & Lucky' },
        ].map(({ icon: Icon, label }) => (
          <span
            key={label}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold text-slate-200 backdrop-blur"
          >
            <Icon className="h-3 w-3 text-emerald-300" />
            {label}
          </span>
        ))}
      </div>
    </div>
  </section>
);
