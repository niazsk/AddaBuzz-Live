import React from 'react';

export type SeatCapacity = 7 | 15 | 24;

/** Normalizes any legacy seat count to one of the three supported layouts. */
export function seatCapacityOf(count: number): SeatCapacity {
  if (count <= 7) return 7;
  if (count <= 15) return 15;
  return 24;
}

const SEAT_MAX_PX: Record<SeatCapacity, number> = { 7: 55, 15: 39, 24: 29 };
// Guest seats render in full plus the Host slot: 24-seat rooms = 25 cells, so
// 5 columns give a balanced 5x5 grid with no stranded seat on its own row.
const GRID_COLS: Record<SeatCapacity, number> = { 7: 4, 15: 4, 24: 5 };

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

/** 3D-styled warm tan plush armchair SVG (fallback when no PNG is provided) */
export const ArmchairIcon: React.FC<{ className?: string }> = ({ className = 'h-12 w-12' }) => (
  <svg viewBox='0 0 64 64' fill='none' className={className} aria-hidden='true'>
    <defs>
      <linearGradient id='chairBack' x1='16' y1='10' x2='48' y2='44' gradientUnits='userSpaceOnUse'>
        <stop offset='0%' stopColor='#F5C78E' />
        <stop offset='55%' stopColor='#C98A4B' />
        <stop offset='100%' stopColor='#8C5828' />
      </linearGradient>
      <linearGradient id='chairArm' x1='10' y1='26' x2='54' y2='54' gradientUnits='userSpaceOnUse'>
        <stop offset='0%' stopColor='#E6AE6F' />
        <stop offset='100%' stopColor='#7C4A1E' />
      </linearGradient>
    </defs>
    {/* Legs */}
    <rect x='16' y='48' width='4' height='9' rx='2' fill='#5E3514' />
    <rect x='44' y='48' width='4' height='9' rx='2' fill='#5E3514' />
    {/* Backrest */}
    <rect x='16' y='10' width='32' height='30' rx='10' fill='url(#chairBack)' />
    {/* Left & Right Armrests */}
    <rect x='9' y='25' width='11' height='21' rx='5.5' fill='url(#chairArm)' />
    <rect x='44' y='25' width='11' height='21' rx='5.5' fill='url(#chairArm)' />
    {/* Seat Cushion */}
    <rect x='16' y='34' width='32' height='16' rx='6' fill='#D99B58' />
    <rect x='18' y='36' width='28' height='10' rx='4' fill='#E8B478' opacity='0.55' />
    {/* Soft inner shadow */}
    <circle cx='26' cy='21' r='1.8' fill='#7C4A1E' opacity='0.45' />
    <circle cx='38' cy='21' r='1.8' fill='#7C4A1E' opacity='0.45' />
  </svg>
);

interface RoyalNeonLoungeShellProps {
  seatCount: number;
  hostName?: string;
  hostHandle?: string;
  hostAvatar?: string;
  title?: string;
  category?: string;
  viewers?: number;
  durationText?: string;
  isLive?: boolean;
  giftCount?: number;
  /** Optional: URL to a transparent PNG of a 3D armchair for empty seats */
  armchairImageUrl?: string;
  /**
   * When true, renders ONLY the Royal Neon backdrop (radial gradient,
   * confetti sparkles, waveform) with no header, seats or footer. Used by
   * LiveRoomView so the real room chrome is never duplicated underneath.
   */
  backdropOnly?: boolean;
  /** Callbacks */
  onEndRoom?: () => void;
  onInviteSeat?: (seatIndex: number) => void;
}

/**
 * "Royal Neon Lounge with 3D Armchair Seats" - complete room shell shared by
 * 7, 15, and 24 seat audio rooms.
 *
 * Features:
 * - Deep indigo/violet/magenta radial backdrop with confetti/sparkle accents
 * - Clean horizontal audio waveform behind the second row of seats
 * - NO trophy/cup icon and NO concentric floor rings
 * - Empty seats: 3D warm tan armchair with "+" overlay, in frosted glass ring
 *   with amber border and numbered badge
 * - High-contrast crimson/rose glass "X" close button (z-30, h-10 w-10)
 */
export const RoyalNeonLoungeShell: React.FC<RoyalNeonLoungeShellProps> = ({
  seatCount,
  hostName = 'Host',
  hostHandle = '@host',
  hostAvatar,
  title = 'AddaBuzz Live',
  category = 'Music',
  viewers = 1,
  durationText = '16:03',
  isLive = false,
  giftCount = 0,
  armchairImageUrl,
  backdropOnly = false,
  onEndRoom,
  onInviteSeat,
}) => {
  const { capacity } = getRoomSeatLayout(seatCount);
  const guestCount = capacity; // mock preview: Host + capacity guest seats

  // Grid config per capacity
  const gridCols = { 7: 4, 15: 4, 24: 5 }[capacity];
  const seatSize = { 7: 78, 15: 60, 24: 48 }[capacity];
  const badgeSize = { 7: 5, 15: 4, 24: 3.5 }[capacity];

  const waveCount = capacity === 24 ? 64 : capacity === 15 ? 56 : 48;
  const waveBarHeights = Array.from({ length: waveCount }, (_, i) => {
    const t = i / (waveCount - 1);
    const envelope = Math.sin(Math.PI * t) ** 0.9;
    const detail = 0.4 + 0.6 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.47));
    return Math.max(3, Math.round(44 * envelope * detail));
  });

  const displaySeats = Array.from({ length: guestCount }, (_, i) => ({
    index: i,
    seatNumber: i + 1,
    userId: undefined as string | undefined,
    name: undefined as string | undefined,
    avatarUrl: undefined as string | undefined,
  }));

  return (
    <div
      className={
        backdropOnly
          ? 'pointer-events-none absolute inset-0 overflow-hidden'
          : 'relative min-h-screen w-full overflow-hidden bg-[#090614] text-white flex flex-col justify-between px-3.5 py-3 select-none'
      }
    >
      {/* Deep indigo/violet/magenta radial backdrop with side glows */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-0'
        style={{
          background:
            'radial-gradient(circle at 50% 32%, #240d44 0%, #14082b 55%, #090514 100%)',
        }}
      />
      {/* Subtle magenta (left) & violet (right) side glows */}
      <span
        aria-hidden='true'
        className='pointer-events-none absolute -left-20 top-1/3 h-72 w-44 rounded-full bg-fuchsia-600/15 blur-3xl'
      />
      <span
        aria-hidden='true'
        className='pointer-events-none absolute -right-20 top-1/3 h-72 w-44 rounded-full bg-violet-600/20 blur-3xl'
      />

      {/* Top-left & top-right confetti sparkles - pinned to the header band so
          they never collide with the Host avatar or the seat rows */}
      <div aria-hidden='true' className='pointer-events-none absolute inset-x-0 top-14 h-16 overflow-hidden opacity-80'>
        <span className='absolute left-4 top-1 text-[10px] text-amber-300'>✦</span>
        <span className='absolute left-10 top-6 h-2.5 w-1 rotate-45 rounded-full bg-fuchsia-400/80' />
        <span className='absolute left-16 top-0 h-1 w-2.5 -rotate-12 rounded-full bg-teal-300/80' />
        <span className='absolute right-10 top-7 h-1.5 w-1.5 rounded-full bg-amber-300/90' />
        <span className='absolute right-16 top-0 h-2 w-1 -rotate-12 rounded-full bg-violet-300/80' />
      </div>

      {/* Clean horizontal audio waveform behind the seats */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-x-0 top-[52%] flex h-14 -translate-y-1/2 items-center justify-center gap-[4px] px-4 opacity-35'
      >
        {waveBarHeights.map((h, i) => (
          <span
            key={i}
            className='w-[2px] shrink-0 rounded-full bg-gradient-to-b from-fuchsia-300/90 via-violet-300/70 to-fuchsia-300/90'
            style={{ height: h }}
          />
        ))}
      </div>

      {/* Header - Host info + stats */}
      {!backdropOnly && (
        <>
      <header className='relative z-20 flex flex-col gap-2'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2.5 rounded-2xl border border-purple-300/20 bg-white/[0.07] px-2.5 py-1.5 backdrop-blur-md'>
            <div className='h-9 w-9 overflow-hidden rounded-full border border-fuchsia-300/55 bg-purple-950'>
              {hostAvatar ? (
                <img src={hostAvatar} alt={hostName} className='h-full w-full object-cover' />
              ) : (
                <div className='flex h-full w-full items-center justify-center text-xs font-bold text-fuchsia-200'>
                  {hostName.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <div className='leading-tight'>
              <div className='text-[13px] font-bold text-white'>{hostName}</div>
              <div className='text-[10.5px] text-purple-200/75'>{hostHandle}</div>
            </div>
          </div>

          <div className='flex items-center gap-1.5'>
            <span className='rounded-full border border-white/15 bg-[var(--bg-surface)]/45 px-2.5 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-md'>
              👁 {viewers}
            </span>
            <span className='rounded-full border border-teal-300/30 bg-teal-950/60 px-2.5 py-1 text-[11px] font-semibold text-teal-200 backdrop-blur-md'>
              ((•)) {durationText}
            </span>
            <span className='rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-200'>
              {isLive ? 'LIVE' : 'OFF AIR'}
            </span>
            {/* High-contrast crimson/rose glass X button */}
            <button
              type='button'
              onClick={onEndRoom}
              aria-label='End room'
              className='z-30 flex h-10 w-10 items-center justify-center rounded-full border border-rose-200/45 bg-rose-600/85 text-lg font-bold text-white shadow-[0_0_18px_rgba(225,29,72,0.55)] backdrop-blur-md transition hover:bg-rose-500 active:scale-95'
            >
              ✕
            </button>
          </div>
        </div>

        <div className='flex items-center gap-1.5'>
          <span className='font-semibold text-amber-200/95'>★ {title} 🎉</span>
          <span className='rounded-full border border-purple-300/25 bg-purple-950/70 px-2 py-0.5 text-[10px] text-purple-100'>
            {category}
          </span>
          <span className='rounded-full border border-emerald-300/25 bg-emerald-950/70 px-2 py-0.5 text-[10px] text-emerald-200'>
            {seatCount} seats
          </span>
          {giftCount > 0 && (
            <span className='rounded-full border border-amber-300/30 bg-amber-950/60 px-2 py-0.5 text-[10px] text-amber-200'>
              🎁 {giftCount}
            </span>
          )}
        </div>
      </header>

      {/* Main Stage: Host + Numbered Armchair Seats */}
      <main className='relative z-10 my-auto flex-1 overflow-y-auto py-6 pb-20'>
        <div className={`grid ${gridCols === 5 ? 'grid-cols-5' : gridCols === 6 ? 'grid-cols-6' : 'grid-cols-4'} gap-3 items-start`}>
          {/* Host Seat */}
          <div className='flex flex-col items-center'>
            <div className='relative rounded-full p-px transition-all duration-300'>
              <div
                className='flex items-center justify-center rounded-full border-2'
                style={{
                  width: seatSize,
                  height: seatSize,
                  borderColor: '#F59E0B',
                  background: hostAvatar ? 'transparent' : 'linear-gradient(180deg, #1a0d30, #0B0D16)',
                }}
              >
                {hostAvatar && (
                  <img src={hostAvatar} alt={hostName} className='h-full w-full rounded-full object-cover' />
                )}
              </div>
            </div>
            <span className='mt-1.5 text-[11px] font-semibold text-white truncate max-w-[84px]'>{hostName}</span>
            {giftCount > 0 && <span className='text-[10px] text-amber-200'>🎁 {giftCount}</span>}
          </div>

          {/* Guest Seats with 3D Armchair Icon + White Plus */}
          {displaySeats.map((seat) => {
            const seatNum = seat.seatNumber;
            const chairPx = capacity === 7 ? 34 : capacity === 15 ? 26 : 20;

            return (
              <button
                key={seat.index}
                type='button'
                onClick={() => onInviteSeat?.(seat.index)}
                className='group flex flex-col items-center'
              >
                <div
                  className='relative flex items-center justify-center rounded-full border-[1.5px] bg-gradient-to-b from-[var(--bg-surface)]/0.08 via-purple-950/55 to-[#160b2a]/85 shadow-[0_0_18px_rgba(251,191,36,0.25),inset_0_0_16px_rgba(255,255,255,0.08)] backdrop-blur-md transition group-active:scale-95'
                  style={{
                    width: seatSize,
                    height: seatSize,
                    borderColor: '#FABF62',
                  }}
                >
                  {/* Number Badge — seated on the outer rim, never over the chair */}
                  <span
                    className='absolute -right-1 -top-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full border px-0.5 font-bold'
                    style={{
                      borderColor: '#FACC15',
                      background: '#241236',
                      color: '#FACC15',
                      fontSize: badgeSize === 5 ? '10px' : badgeSize === 4 ? '9px' : '8px',
                    }}
                  >
                    {seatNum}
                  </span>

                  {/* 3D Armchair (seat number badge sits on the outer rim) */}
                  <div className='relative flex items-center justify-center'>
                    {armchairImageUrl ? (
                      <img
                        src={armchairImageUrl}
                        alt='Seat armchair'
                        className='object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]'
                        style={{ width: chairPx, height: chairPx }}
                      />
                    ) : (
                      <span style={{ width: chairPx, height: chairPx }} className='block'>
                        <ArmchairIcon className='h-full w-full' />
                      </span>
                    )}
                  </div>
                </div>
                <span className='mt-1.5 text-[10.5px] font-medium text-purple-100/90 truncate max-w-[70px]'>
                  Invite
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className='relative z-20 mx-auto flex w-full max-w-[420px] items-center justify-between gap-1.5 rounded-3xl border border-white/15 bg-[#120b24]/88 px-2.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-xl'>
        <button
          type='button'
          onClick={() => {
            /* mute toggle */
          }}
          className='flex h-10 w-11 items-center justify-center rounded-2xl text-sm font-bold transition bg-rose-500/90 text-white'
        >
          🔇
        </button>
        <button
          type='button'
          onClick={() => {
            /* open chat */
          }}
          className='flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] py-2 text-xs font-semibold text-white'
        >
          <span>💬</span>
          <span>Chat</span>
        </button>
        <button
          type='button'
          onClick={() => {
            /* open gifts */
          }}
          className='flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-300/90 text-base text-slate-950'
        >
          🎁
        </button>
        <button
          type='button'
          onClick={() => {
            /* open games */
          }}
          className='flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-400/90 text-base text-slate-950'
        >
          🎮
        </button>
        <button
          type='button'
          onClick={() => {
            /* open members */
          }}
          className='flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-sm'
        >
          👥
        </button>
        <button
          type='button'
          onClick={() => {
            /* invite */
          }}
          className='flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-sm'
        >
          👤+
        </button>
        <button
          type='button'
          onClick={() => {
            /* settings */
          }}
          className='flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-sm'
        >
          🎛
        </button>
      </footer>
        </>
      )}
    </div>
  );
};