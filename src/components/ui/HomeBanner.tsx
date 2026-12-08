import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * Home hero banner: the AddaBuzz LIVE artwork shipped from
 * public/home-banner.jpeg. Height is capped so the banner stays compact on
 * phones and grows on larger screens without pushing the room list away.
 */
export const HomeBanner: React.FC = () => (
  <section className="relative overflow-hidden rounded-3xl border border-violet-400/25">
    <img
      src="/home-banner.jpeg"
      alt="AddaBuzz Live — Voice Chat, Live Rooms & Hangouts. Connect, Chat & Share Your Moments!"
      className="block h-[clamp(150px,24vw,300px)] w-full object-cover"
      loading="eager"
      decoding="async"
    />
    <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-black/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-200 backdrop-blur">
      <Sparkles className="h-3.5 w-3.5" />
      Live now
    </span>
  </section>
);