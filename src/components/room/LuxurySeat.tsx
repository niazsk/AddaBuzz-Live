import React from 'react';

interface LuxuryThroneProps {
  compact?: boolean;
  locked?: boolean;
  label?: string;
}

/**
 * CSS-only 3D luxury armchair used for empty seats.
 * Layered backrest, inner padding, cushion, armrests and pedestal are stacked
 * with perspective + rotateX so it reads as a solid gold throne rather than a
 * flat icon.
 */
export const LuxuryThrone: React.FC<LuxuryThroneProps> = ({ compact, locked, label }) => {
  const gold = locked
    ? {
        back: 'linear-gradient(180deg, rgba(203,213,225,0.55), rgba(71,85,105,0.55) 45%, rgba(15,23,42,0.85))',
        edge: 'rgba(203,213,225,0.45)',
        cushion:
          'radial-gradient(ellipse at 50% 35%, rgba(226,232,240,0.75), rgba(100,116,139,0.55) 55%, rgba(15,23,42,0.9))',
      }
    : {
        back: 'linear-gradient(180deg, rgba(255,236,170,0.96), rgba(212,160,23,0.62) 45%, rgba(66,40,8,0.88))',
        edge: 'rgba(253,230,138,0.55)',
        cushion:
          'radial-gradient(ellipse at 50% 35%, rgba(255,240,190,0.98), rgba(212,160,23,0.66) 55%, rgba(60,36,8,0.9))',
      };

  return (
    <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-0.5">
      <div
        className={`relative [transform-style:preserve-3d] ${
          compact ? 'h-[62%] w-[58%]' : 'h-[70%] w-[66%]'
        }`}
        style={{ transform: 'perspective(520px) rotateX(14deg)' }}
      >
        {/* Halo */}
        <div
          className={`absolute -inset-2 rounded-[50%] blur-md ${
            locked ? 'bg-slate-400/10' : 'bg-amber-400/15'
          }`}
        />

        {/* Backrest */}
        <div
          className="absolute left-1/2 top-0 h-[66%] w-[88%] -translate-x-1/2 rounded-t-[45%] border shadow-[inset_0_2px_6px_rgba(255,255,255,0.55),inset_0_-6px_12px_rgba(0,0,0,0.55),0_10px_22px_rgba(0,0,0,0.6)]"
          style={{ background: gold.back, borderColor: gold.edge }}
        />
        {/* Inner back padding */}
        <div className="absolute left-1/2 top-[8%] h-[50%] w-[64%] -translate-x-1/2 rounded-t-[42%] bg-[linear-gradient(180deg,rgba(58,38,12,0.92),rgba(18,13,6,0.92))] ring-1 ring-amber-300/25" />
        {/* Top shine */}
        <div className="absolute left-1/2 top-[6%] h-[42%] w-[52%] -translate-x-1/2 rounded-t-[45%] bg-gradient-to-b from-white/35 to-transparent" />

        {/* Cushion */}
        <div
          className="absolute bottom-[20%] left-1/2 h-[34%] w-[94%] -translate-x-1/2 rounded-[50%] border shadow-[inset_0_-4px_10px_rgba(0,0,0,0.5),0_8px_16px_rgba(0,0,0,0.55)]"
          style={{ background: gold.cushion, borderColor: gold.edge }}
        />

        {/* Armrests */}
        <div className="absolute bottom-[26%] left-[-3%] h-[22%] w-[16%] rounded-full bg-[linear-gradient(180deg,rgba(255,236,170,0.92),rgba(150,105,15,0.72))] shadow-[0_4px_8px_rgba(0,0,0,0.5)]" />
        <div className="absolute bottom-[26%] right-[-3%] h-[22%] w-[16%] rounded-full bg-[linear-gradient(180deg,rgba(255,236,170,0.92),rgba(150,105,15,0.72))] shadow-[0_4px_8px_rgba(0,0,0,0.5)]" />

        {/* Pedestal */}
        <div className="absolute -bottom-0.5 left-1/2 h-[12%] w-[52%] -translate-x-1/2 rounded-b-md bg-gradient-to-b from-amber-300/75 to-amber-900/65" />

        {label && (
          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8.5px] font-bold tracking-wide text-amber-200/90">
            {label}
          </span>
        )}
      </div>
    </div>
  );
};

/** Golden seat-number plaque (1..N). */
export const SeatNumberPlaque: React.FC<{ n: number }> = ({ n }) => (
  <span className="pointer-events-none absolute left-1 top-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-full border border-amber-300/50 bg-black/70 px-1 text-[8px] font-black tabular-nums text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.35)]">
    {n}
  </span>
);
