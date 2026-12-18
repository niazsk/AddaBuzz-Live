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
  const palette = locked
    ? {
        frame: 'linear-gradient(145deg, rgba(203,213,225,0.6), rgba(71,85,105,0.65) 50%, rgba(15,23,42,0.9))',
        edge: 'rgba(203,213,225,0.45)',
        leather: 'linear-gradient(180deg, #1e293b 0%, #0f172a 65%, #020617 100%)',
        cushion: 'radial-gradient(ellipse at 50% 30%, #334155 0%, #1e293b 58%, #0f172a 100%)',
        arm: 'linear-gradient(180deg, rgba(148,163,184,0.8), rgba(51,65,85,0.85))',
      }
    : {
        frame: 'linear-gradient(145deg, #fef08a 0%, #eab308 32%, #a16207 70%, #451a03 100%)',
        edge: 'rgba(253,224,71,0.7)',
        leather: 'linear-gradient(180deg, #2b1d14 0%, #170f0a 62%, #0a0604 100%)',
        cushion: 'radial-gradient(ellipse at 50% 28%, #3a271a 0%, #1f140d 60%, #0d0805 100%)',
        arm: 'linear-gradient(180deg, #fde047 0%, #ca8a04 45%, #713f12 100%)',
      };

  return (
    <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-0.5">
      <div
        className={`relative [transform-style:preserve-3d] ${
          compact ? 'h-[68%] w-[64%]' : 'h-[76%] w-[72%]'
        }`}
        style={{ transform: 'perspective(560px) rotateX(14deg)' }}
      >
        {/* Ambient under-chair glow */}
        <div
          className={`absolute -inset-2 rounded-[50%] blur-md ${
            locked ? 'bg-slate-400/10' : 'bg-amber-400/18'
          }`}
        />

        {/* Sculpted gold outer backrest frame */}
        <div
          className="absolute left-1/2 top-0 h-[66%] w-[86%] -translate-x-1/2 rounded-t-[44%] border shadow-[inset_0_2px_6px_rgba(255,255,255,0.5),0_10px_22px_rgba(0,0,0,0.7)]"
          style={{ background: palette.frame, borderColor: palette.edge }}
        />

        {/* Tufted dark leather backrest */}
        <div
          className="absolute left-1/2 top-[6%] h-[55%] w-[72%] -translate-x-1/2 rounded-t-[40%] border border-amber-300/25 shadow-[inset_0_4px_10px_rgba(0,0,0,0.85)]"
          style={{ background: palette.leather }}
        >
          {/* Subtle tufted diamond/button highlights */}
          <div className="absolute inset-x-[18%] top-[22%] h-[42%] bg-[radial-gradient(circle_at_30%_30%,rgba(255,236,170,0.16)_0,transparent_18%),radial-gradient(circle_at_70%_30%,rgba(255,236,170,0.16)_0,transparent_18%),radial-gradient(circle_at_50%_72%,rgba(255,236,170,0.16)_0,transparent_18%)]" />
          {/* Center + icon for empty joinable seats */}
          {!locked && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-4 w-4 items-center justify-center rounded-full border border-amber-300/55 bg-black/55 text-[10px] font-bold leading-none text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.35)]">
                +
              </span>
            </div>
          )}
        </div>

        {/* Plush leather seat cushion with gold rim */}
        <div
          className="absolute bottom-[19%] left-1/2 h-[33%] w-[92%] -translate-x-1/2 rounded-[45%] border shadow-[inset_0_2px_6px_rgba(255,255,255,0.12),inset_0_-5px_10px_rgba(0,0,0,0.85),0_8px_16px_rgba(0,0,0,0.65)]"
          style={{ background: palette.cushion, borderColor: palette.edge }}
        />

        {/* Left & Right sculpted gold-trimmed armrests */}
        <div
          className="absolute bottom-[23%] left-[-4%] h-[28%] w-[18%] rounded-full border border-amber-200/50 shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          style={{ background: palette.arm }}
        />
        <div
          className="absolute bottom-[23%] right-[-4%] h-[28%] w-[18%] rounded-full border border-amber-200/50 shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          style={{ background: palette.arm }}
        />

        {/* Carved gold pedestal base */}
        <div
          className="absolute bottom-[4%] left-1/2 h-[14%] w-[56%] -translate-x-1/2 rounded-b-lg border-t border-amber-200/40 shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
          style={{ background: palette.frame }}
        />

        {label && (
          <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/35 bg-black/75 px-1.5 py-px text-[8px] font-bold tracking-wide text-amber-200 shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
            {label}
          </span>
        )}
      </div>
    </div>
  );
};

/** Golden seat-number plaque (1..N), seated on the outer rim of the ring. */
export const SeatNumberPlaque: React.FC<{ n: number }> = ({ n }) => (
  <span className="pointer-events-none absolute -right-1 -top-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-full border border-amber-300/50 bg-black/70 px-1 text-[8px] font-black tabular-nums text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.35)]">
    {n}
  </span>
);
