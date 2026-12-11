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
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden [perspective:950px]"
    >
      {/* Black-and-gold ambience */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#050403_0%,#0b0904_52%,#050403_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(212,175,55,0.28),transparent_62%)]" />

      {/* Chandelier light rays */}
      <div
        className="absolute left-1/2 top-0 h-[70%] w-[150%] -translate-x-1/2 opacity-45"
        style={{
          background:
            'conic-gradient(from 180deg at 50% 0%, transparent 0deg, rgba(212,175,55,0.24) 10deg, transparent 22deg, transparent 40deg, rgba(212,175,55,0.16) 52deg, transparent 64deg, transparent 110deg, rgba(212,175,55,0.20) 122deg, transparent 134deg)',
        }}
      />

      {/* 3D Tilted Stage Presets */}
      <div className="absolute inset-0 [transform-style:preserve-3d]">
        {tier === 1 && (
          <>
            {/* 8-Seat Boardroom: outer glowing ring + prominent golden circular table */}
            <div
              className="absolute left-1/2 top-[53%] h-52 w-[78%] rounded-[50%] border border-amber-300/35 border-b-[3px] border-b-amber-500/50 bg-[radial-gradient(ellipse_at_50%_30%,rgba(251,191,36,0.14),rgba(120,82,10,0.06)_60%,transparent_80%)] shadow-[0_16px_60px_rgba(212,175,55,0.22)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
            <div
              className="absolute left-1/2 top-[51%] h-32 w-[48%] rounded-[50%] border border-amber-200/50 border-b-[4px] border-b-amber-500/70 bg-[radial-gradient(ellipse_at_50%_35%,rgba(255,244,200,0.42),rgba(180,125,20,0.32)_55%,rgba(45,28,5,0.45)_82%)] shadow-[0_16px_60px_rgba(212,175,55,0.34),inset_0_2px_18px_rgba(255,248,220,0.35)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(34deg) translateZ(16px)' }}
            />
          </>
        )}
        {tier === 2 && (
          <>
            {/* 14-Seat VIP Lounge: two-tier curved 3D stage + glowing VIP center pedestal */}
            <div
              className="absolute left-1/2 top-[38%] h-40 w-[86%] rounded-[50%] border border-amber-300/35 border-b-[3px] border-b-amber-500/50 bg-gradient-to-b from-amber-300/12 to-transparent shadow-[0_14px_50px_rgba(212,175,55,0.20)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(10px)' }}
            />
            <div
              className="absolute left-1/2 top-[60%] h-52 w-[94%] rounded-[50%] border border-amber-300/25 border-b-[3px] border-b-amber-600/40 bg-gradient-to-b from-amber-400/[0.07] to-transparent shadow-[0_18px_60px_rgba(0,0,0,0.65)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
            <div
              className="absolute left-1/2 top-[51%] h-28 w-[44%] rounded-[50%] border border-amber-200/55 border-b-[4px] border-b-amber-400/75 bg-[radial-gradient(ellipse_at_50%_40%,rgba(255,243,196,0.45),rgba(217,119,6,0.28)_55%,transparent_80%)] shadow-[0_0_65px_rgba(251,191,36,0.38),inset_0_2px_16px_rgba(255,255,255,0.3)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(34deg) translateZ(18px)' }}
            />
          </>
        )}
        {tier === 3 && (
          <>
            {/* 20-Seat Grand Amphitheater: 3-tier curved stage + glowing side stair risers */}
            <div
              className="absolute left-1/2 top-[30%] h-32 w-[82%] rounded-[50%] border border-amber-300/35 border-b-2 border-b-amber-500/45 shadow-[0_12px_40px_rgba(212,175,55,0.18)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(16px)' }}
            />
            <div
              className="absolute left-1/2 top-[50%] h-44 w-[90%] rounded-[50%] border border-amber-300/25 border-b-[3px] border-b-amber-500/38 shadow-[0_14px_50px_rgba(0,0,0,0.6)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(8px)' }}
            />
            <div
              className="absolute left-1/2 top-[68%] h-56 w-[98%] rounded-[50%] border border-amber-300/18 border-b-[3px] border-b-amber-600/35 shadow-[0_20px_70px_rgba(0,0,0,0.72)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
            {/* Left & Right glowing amphitheater stair risers */}
            <div className="absolute left-2 top-[28%] h-[42%] w-10 rounded-r-xl bg-[repeating-linear-gradient(180deg,rgba(251,191,36,0.24)_0px,rgba(251,191,36,0.24)_3px,transparent_3px,transparent_14px)] opacity-60 blur-[0.3px]" />
            <div className="absolute right-2 top-[28%] h-[42%] w-10 rounded-l-xl bg-[repeating-linear-gradient(180deg,rgba(251,191,36,0.24)_0px,rgba(251,191,36,0.24)_3px,transparent_3px,transparent_14px)] opacity-60 blur-[0.3px]" />
            {/* Central golden pedestal */}
            <div
              className="absolute left-1/2 top-[50%] h-24 w-[40%] rounded-[50%] border border-amber-200/45 border-b-[3px] border-b-amber-500/60 bg-[radial-gradient(ellipse_at_50%_35%,rgba(255,236,170,0.36),rgba(120,82,10,0.28)_55%,transparent_76%)] shadow-[0_14px_55px_rgba(212,175,55,0.30)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(34deg) translateZ(16px)' }}
            />
          </>
        )}
      </div>

      {/* Centre trophy pedestal (raised so the Host can sit in the middle) */}
      <div className="absolute left-1/2 top-[30%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <div className="absolute -inset-10 rounded-full bg-amber-400/20 blur-3xl" />
        <Trophy
          className="relative h-12 w-12 text-amber-300 drop-shadow-[0_6px_22px_rgba(251,191,36,0.9)]"
          strokeWidth={1.4}
        />
        <div className="relative mt-0.5 h-2.5 w-11 rounded-sm border-t border-amber-100/60 bg-gradient-to-b from-amber-200/90 to-amber-800/85 shadow-[0_4px_12px_rgba(0,0,0,0.75)]" />
        <div className="relative h-2 w-18 rounded-[50%] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent shadow-[0_0_16px_rgba(251,191,36,0.5)]" />
      </div>

      {/* Subtle tier step light bands */}
      <div className="absolute inset-x-0 bottom-0 h-[42%] bg-[repeating-linear-gradient(180deg,rgba(212,175,55,0.05)_0px,rgba(212,175,55,0.05)_1px,transparent_1px,transparent_26px)]" />

      {/* Floor vignette */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 to-transparent" />
    </div>
  );
};
