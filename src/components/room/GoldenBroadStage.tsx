import React from 'react';
import { Trophy } from 'lucide-react';

interface GoldenBroadStageProps {
  seatCount: number;
}

/**
 * Decorative "Golden Luxury 3D Broad Room" backdrop.
 * Pure presentation: no state, no handlers, pointer-events disabled.
 *  8 seats  -> circular golden table with a centre trophy
 * 14 seats  -> two-tier golden lounge / boardroom
 * 20 seats  -> multi-tier golden amphitheatre
 */
export const GoldenBroadStage: React.FC<GoldenBroadStageProps> = ({ seatCount }) => {
  const tier = seatCount >= 20 ? 3 : seatCount >= 14 ? 2 : 1;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Black-and-gold ambience */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#050403_0%,#0b0904_52%,#050403_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(212,175,55,0.24),transparent_62%)]" />

      {/* Chandelier light rays */}
      <div
        className="absolute left-1/2 top-0 h-[70%] w-[150%] -translate-x-1/2 opacity-40"
        style={{
          background:
            'conic-gradient(from 180deg at 50% 0%, transparent 0deg, rgba(212,175,55,0.22) 10deg, transparent 22deg, transparent 40deg, rgba(212,175,55,0.14) 52deg, transparent 64deg, transparent 110deg, rgba(212,175,55,0.18) 122deg, transparent 134deg)',
        }}
      />

      {/* Tier rings */}
      {tier === 1 && (
        <>
          <div className="absolute left-1/2 top-[52%] h-44 w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/35 bg-gradient-to-b from-amber-300/10 to-transparent shadow-[0_0_90px_rgba(212,175,55,0.18)]" />
          <div className="absolute left-1/2 top-[52%] h-28 w-[48%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-200/25" />
        </>
      )}
      {tier === 2 && (
        <>
          <div className="absolute left-1/2 top-[46%] h-36 w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/30 bg-gradient-to-b from-amber-300/10 to-transparent" />
          <div className="absolute left-1/2 top-[58%] h-48 w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/20 bg-gradient-to-b from-amber-400/[0.07] to-transparent" />
        </>
      )}
      {tier === 3 && (
        <>
          <div className="absolute left-1/2 top-[42%] h-32 w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/30" />
          <div className="absolute left-1/2 top-[54%] h-44 w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/22" />
          <div className="absolute left-1/2 top-[66%] h-56 w-[100%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-300/15" />
        </>
      )}

      {/* Golden centre table */}
      <div className="absolute left-1/2 top-[50%] h-24 w-[48%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-amber-200/30 bg-[radial-gradient(ellipse_at_50%_35%,rgba(255,236,170,0.32),rgba(120,82,10,0.30)_55%,transparent_76%)] shadow-[0_0_70px_rgba(212,175,55,0.25)]" />

      {/* Centre trophy pedestal (raised so the Host can sit in the middle) */}
      <div className="absolute left-1/2 top-[30%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <div className="absolute -inset-10 rounded-full bg-amber-400/15 blur-3xl" />
        <Trophy
          className="relative h-12 w-12 text-amber-300 drop-shadow-[0_0_22px_rgba(251,191,36,0.85)]"
          strokeWidth={1.4}
        />
        <div className="relative mt-0.5 h-2 w-10 rounded-sm bg-gradient-to-b from-amber-200/85 to-amber-700/75 shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
        <div className="relative h-1.5 w-16 rounded-full bg-gradient-to-r from-transparent via-amber-300/65 to-transparent" />
      </div>

      {/* Tier step light bands */}
      <div className="absolute inset-x-0 bottom-0 h-[42%] bg-[repeating-linear-gradient(180deg,rgba(212,175,55,0.05)_0px,rgba(212,175,55,0.05)_1px,transparent_1px,transparent_26px)]" />

      {/* Floor vignette */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
    </div>
  );
};
