import React from 'react';

interface HomeBannerProps {
  /** Number of live rooms; shows in the "live now" badge. */
  liveCount?: number;
}

/**
 * Home hero banner: the AddaBuzz LIVE artwork (public/home-banner.jpeg).
 * The "live now" badge and the mic/radio icon inside the artwork sit top-left,
 * and the Discover heading + description stay just below the banner.
 */
export const HomeBanner: React.FC<HomeBannerProps> = ({ liveCount = 0 }) => (
  <section className="space-y-3">
    <div className="relative overflow-hidden rounded-3xl border border-violet-400/25">
      {/* Artwork */}
      <img
        src="/home-banner.jpeg"
        alt="AddaBuzz Live — Voice Chat, Live Rooms & Hangouts. Connect, Chat & Share Your Moments!"
        className="block h-auto w-full"
        loading="eager"
        decoding="async"
      />

      {/* Live now badge — top-left, inside the banner */}
      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-[var(--bg-surface)]/45 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-rose-200 backdrop-blur sm:left-4 sm:top-4">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-rose-400" />
        {liveCount > 0 ? `${liveCount} live now` : 'Live now'}
      </span>
    </div>

    {/* Discover heading — just below the banner */}
    <div className="px-0.5">
      <h1 className="font-display text-[27px] font-black leading-tight sm:text-3xl">
        <span className="bg-gradient-to-r from-via-sky-100 to-cyan-200 bg-clip-text text-transparent">
          Discover
        </span>
      </h1>
      <p className="mt-1 text-xs text-slate-400">
        Live rooms, creators and moments happening right now.
      </p>
    </div>
  </section>
);