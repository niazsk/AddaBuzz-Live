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

      {/* Centre trophy pedestal */}
      <div className="absolute left-1/2 top-[47%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <div className="absolute -inset-8 rounded-full bg-amber-400/10 blur-2xl" />
        <Trophy className="relative h-9 w-9 text-amber-300/75 drop-shadow-[0_0_18px_rgba(251,191,36,0.65)]" strokeWidth={1.5} />
        <div className="relative mt-1 h-1.5 w-16 rounded-full bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" />
      </div>

      {/* Floor vignette */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
    </div>
  );
};
