import React from 'react';

export type SeatCapacity = 7 | 15 | 24;

/** Normalizes any legacy seat count to one of the three supported layouts. */
export function seatCapacityOf(count: number): SeatCapacity {
  if (count <= 7) return 7;
  if (count <= 15) return 15;
  return 24;
}

const SEAT_MAX_PX: Record<SeatCapacity, number> = { 7: 76, 15: 58, 24: 46 };
const GRID_COLS: Record<SeatCapacity, number> = { 7: 4, 15: 4, 24: 6 };

/**
 * Single source of truth for the three audio-room seat layouts. Keeping the
 * grid columns and the maximum seat diameter here means the 7, 15 and 24 seat
 * rooms can never drift apart.
 */
export function getRoomSeatLayout(seatCount: number): {
  capacity: SeatCapacity;
  guestCount: number;
  gridCols: number;
  seatMaxPx: number;
} {
  const capacity = seatCapacityOf(seatCount);
  return {
    capacity,
    guestCount: capacity - 1,
    gridCols: GRID_COLS[capacity],
    seatMaxPx: SEAT_MAX_PX[capacity],
  };
}

interface RoyalNeonLoungeShellProps {
  seatCount: number;
  /** Optional slots so every capacity shares the same chrome. */
  topBar?: React.ReactNode;
  bottomBar?: React.ReactNode;
}

/**
 * "Royal Neon Lounge" backdrop shared by the 7, 15 and 24 seat audio rooms:
 * royal aurora glows, a horizontal soundwave band and a floor vignette.
 * No trophy/cup and no concentric floor rings. Pure presentation.
 */
export const RoyalNeonLoungeShell: React.FC<RoyalNeonLoungeShellProps> = ({
  seatCount,
  topBar,
  bottomBar,
}) => {
  const { capacity } = getRoomSeatLayout(seatCount);
  const waveBars = capacity === 24 ? 56 : capacity === 15 ? 48 : 40;

  return (
    <div aria-hidden={!topBar && !bottomBar} className="absolute inset-0 overflow-hidden">
      {/* Royal neon aurora */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 28%, rgba(168,85,247,0.34), rgba(88,28,135,0.22) 42%, rgba(9,6,20,0.98) 78%), linear-gradient(180deg, #1b0b33 0%, #100824 52%, #070510 100%)',
        }}
      />
      <div className="absolute -top-24 left-1/2 h-72 w-[120%] -translate-x-1/2 rounded-full bg-fuchsia-500/20 blur-3xl" />
      <div className="absolute bottom-0 left-1/4 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="absolute bottom-10 right-1/4 h-56 w-56 rounded-full bg-amber-300/10 blur-3xl" />

      {/* Horizontal soundwave band */}
      <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-[3px] opacity-30">
        {Array.from({ length: waveBars }).map((_, i) => (
          <span
            key={i}
            className="w-[3px] animate-pulse rounded-full bg-gradient-to-t from-fuchsia-400/0 via-fuchsia-300 to-cyan-300/0"
            style={{
              height: `${8 + ((i * 37) % 28)}px`,
              animationDelay: `${(i % 12) * 90}ms`,
            }}
          />
        ))}
      </div>

      {/* Floor vignette only */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />

      {topBar}
      {bottomBar}
    </div>
  );
};
