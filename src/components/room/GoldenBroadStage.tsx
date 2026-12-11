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

      {/* 3D Tilted Stage Rings */}
      <div className="absolute inset-0 [transform-style:preserve-3d]">
        {tier === 1 && (
          <>
            <div
              className="absolute left-1/2 top-[52%] h-48 w-[76%] rounded-[50%] border border-amber-300/35 border-b-[3px] border-b-amber-500/50 bg-[radial-gradient(ellipse_at_50%_30%,rgba(251,191,36,0.14),rgba(120,82,10,0.06)_60%,transparent_80%)] shadow-[0_16px_60px_rgba(212,175,55,0.22)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
            <div
              className="absolute left-1/2 top-[52%] h-32 w-[50%] rounded-[50%] border border-amber-200/30 border-b-2 border-b-amber-400/45 shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(10px)' }}
            />
          </>
        )}
        {tier === 2 && (
          <>
            <div
              className="absolute left-1/2 top-[46%] h-40 w-[86%] rounded-[50%] border border-amber-300/30 border-b-[3px] border-b-amber-500/45 bg-gradient-to-b from-amber-300/10 to-transparent shadow-[0_14px_50px_rgba(212,175,55,0.18)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(8px)' }}
            />
            <div
              className="absolute left-1/2 top-[58%] h-52 w-[96%] rounded-[50%] border border-amber-300/20 border-b-[3px] border-b-amber-600/35 bg-gradient-to-b from-amber-400/[0.06] to-transparent shadow-[0_18px_60px_rgba(0,0,0,0.65)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
          </>
        )}
        {tier === 3 && (
          <>
            <div
              className="absolute left-1/2 top-[42%] h-36 w-[78%] rounded-[50%] border border-amber-300/30 border-b-2 border-b-amber-500/40 shadow-[0_12px_40px_rgba(212,175,55,0.16)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(14px)' }}
            />
            <div
              className="absolute left-1/2 top-[54%] h-48 w-[90%] rounded-[50%] border border-amber-300/22 border-b-[3px] border-b-amber-500/35 shadow-[0_14px_50px_rgba(0,0,0,0.6)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg) translateZ(6px)' }}
            />
            <div
              className="absolute left-1/2 top-[66%] h-60 w-[100%] rounded-[50%] border border-amber-300/15 border-b-[3px] border-b-amber-600/30 shadow-[0_20px_70px_rgba(0,0,0,0.7)]"
              style={{ transform: 'translate(-50%, -50%) rotateX(36deg)' }}
            />
          </>
        )}

        {/* 3D Golden centre table */}
        <div
          className="absolute left-1/2 top-[50%] h-28 w-[48%] rounded-[50%] border border-amber-200/40 border-b-[3px] border-b-amber-500/55 bg-[radial-gradient(ellipse_at_50%_35%,rgba(255,236,170,0.34),rgba(120,82,10,0.28)_55%,transparent_76%)] shadow-[0_14px_55px_rgba(212,175,55,0.28),inset_0_2px_16px_rgba(255,243,196,0.22)]"
          style={{ transform: 'translate(-50%, -50%) rotateX(34deg) translateZ(16px)' }}
        />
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
