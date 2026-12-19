import React from 'react';

/**
 * 3D-styled inline SVG/CSS artwork for the eight Lucky gifts.
 *
 * Each design is layered: gradient fills, specular highlights, soft ground
 * shadow and a subtle perspective tilt, with a gentle CSS float on the wrapper.
 * The prices live in the lucky catalog (`src/data/luckyGifts.ts`) so the
 * artwork never duplicates the money math.
 */
export type LuckyGiftArtId =
  | 'kiss'
  | 'rose'
  | 'applause'
  | 'lollipop'
  | 'lucky_star'
  | 'bubble_gun'
  | 'crystal_shoes'
  | 'crystal';

const ART: Record<LuckyGiftArtId, React.ReactNode> = {
  // Glossy crimson 3D lips.
  kiss: (
    <>
      <defs>
        <linearGradient id='lg-kiss-upper' x1='12' y1='20' x2='52' y2='33' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#FB7185' />
          <stop offset='45%' stopColor='#E11D48' />
          <stop offset='100%' stopColor='#881337' />
        </linearGradient>
        <linearGradient id='lg-kiss-lower' x1='14' y1='34' x2='50' y2='52' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#F43F5E' />
          <stop offset='60%' stopColor='#BE123C' />
          <stop offset='100%' stopColor='#7F1D1D' />
        </linearGradient>
      </defs>
      <ellipse cx='32' cy='52' rx='15' ry='3.5' fill='#000' opacity='0.25' />
      <path
        d='M10 32 C16 21 24 23 32 29 C40 23 48 21 54 32 C46 35 38 34 32 34 C26 34 18 35 10 32 Z'
        fill='url(#lg-kiss-upper)'
      />
      <path
        d='M11 33 C18 35 26 35 32 35 C38 35 46 35 53 33 C50 47 40 52 32 52 C24 52 14 47 11 33 Z'
        fill='url(#lg-kiss-lower)'
      />
      <path d='M12 32.5 Q32 36.5 52 32.5' stroke='#4C0519' strokeWidth='0.9' fill='none' opacity='0.85' />
      <ellipse cx='23' cy='27' rx='5' ry='1.7' fill='#fff' opacity='0.45' transform='rotate(-16 23 27)' />
      <ellipse cx='38' cy='38' rx='6' ry='1.9' fill='#fff' opacity='0.28' transform='rotate(-6 38 38)' />
    </>
  ),

  // Layered 3D red rose with glow and leaf.
  rose: (
    <>
      <defs>
        <radialGradient id='lg-rose-core' cx='50%' cy='42%' r='62%'>
          <stop offset='0%' stopColor='#FB7185' />
          <stop offset='55%' stopColor='#E11D48' />
          <stop offset='100%' stopColor='#7F1D1D' />
        </radialGradient>
        <linearGradient id='lg-rose-leaf' x1='32' y1='40' x2='52' y2='50' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#4ADE80' />
          <stop offset='100%' stopColor='#166534' />
        </linearGradient>
      </defs>
      <circle cx='32' cy='30' r='21' fill='#F43F5E' opacity='0.12' />
      <ellipse cx='32' cy='53' rx='14' ry='3.2' fill='#000' opacity='0.25' />
      <path d='M33 46 C39 38 50 38 55 43 C48 50 39 51 33 46 Z' fill='url(#lg-rose-leaf)' />
      <path d='M14 32 C11 19 24 11 32 16 C40 11 53 19 50 32 C53 43 42 51 32 46 C22 51 11 43 14 32 Z' fill='#9F1239' />
      <path d='M18 31 C17 21 27 15 32 20 C37 15 47 21 46 31 C48 40 39 46 32 42 C25 46 16 40 18 31 Z' fill='#BE123C' />
      <path d='M22 30 C22 24 28 20 32 24 C36 20 42 24 42 30 C43 36 37 40 32 37 C27 40 21 36 22 30 Z' fill='url(#lg-rose-core)' />
      <path d='M26 30 C26 26 30 24.5 32 27 C34 24.5 38 26 38 30 C38 33.5 35 35 32 34 C29 35 26 33.5 26 30 Z' fill='#FB7185' />
      <path d='M32 27.5 C35 27.5 36 30.5 33.5 32 C30.5 33.8 27.5 31 29 28.6' stroke='#FECDD3' strokeWidth='1' fill='none' opacity='0.85' />
      <ellipse cx='27' cy='22' rx='4' ry='1.6' fill='#fff' opacity='0.3' transform='rotate(-24 27 22)' />
    </>
  ),

  // Warm 3D clapping hands with gold cuffs and ring highlights.
  applause: (
    <>
      <defs>
        <linearGradient id='lg-applause-skin' x1='20' y1='16' x2='44' y2='46' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#FED7AA' />
          <stop offset='55%' stopColor='#FB923C' />
          <stop offset='100%' stopColor='#C2410C' />
        </linearGradient>
        <linearGradient id='lg-applause-palm' x1='20' y1='38' x2='44' y2='56' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#FDBA74' />
          <stop offset='100%' stopColor='#9A3412' />
        </linearGradient>
      </defs>
      <ellipse cx='32' cy='56' rx='16' ry='3' fill='#000' opacity='0.22' />
      <path d='M32 6 l1.5 5 M23 9 l3 4.5 M41 9 l-3 4.5' stroke='#FDE68A' strokeWidth='1.6' strokeLinecap='round' />
      {/* Left hand */}
      <g transform='rotate(-12 24 40)'>
        <rect x='10' y='24' width='8' height='20' rx='4' fill='url(#lg-applause-skin)' />
        <rect x='17' y='19' width='8' height='25' rx='4' fill='url(#lg-applause-skin)' />
        <rect x='24' y='22' width='8' height='22' rx='4' fill='url(#lg-applause-skin)' />
        <path d='M10 40 h22 v8 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z' fill='url(#lg-applause-palm)' />
        <rect x='10' y='52' width='22' height='5' rx='2.5' fill='#EAB308' />
        <circle cx='21' cy='54.5' r='1.6' fill='#FFF7CC' />
      </g>
      {/* Right hand (mirrored) */}
      <g transform='rotate(12 40 40)'>
        <rect x='46' y='24' width='8' height='20' rx='4' fill='url(#lg-applause-skin)' />
        <rect x='39' y='19' width='8' height='25' rx='4' fill='url(#lg-applause-skin)' />
        <rect x='32' y='22' width='8' height='22' rx='4' fill='url(#lg-applause-skin)' />
        <path d='M32 40 h22 v8 a9 9 0 0 1 -9 9 h-4 a9 9 0 0 1 -9 -9 Z' fill='url(#lg-applause-palm)' />
        <rect x='32' y='52' width='22' height='5' rx='2.5' fill='#EAB308' />
        <circle cx='43' cy='54.5' r='1.6' fill='#FFF7CC' />
      </g>
      <path d='M32 14 l-1.5 5 M32 14 l1.5 5' stroke='#FDE68A' strokeWidth='1.4' strokeLinecap='round' opacity='0.9' />
    </>
  ),

  // Magenta/pink 3D swirl pop with ribbon and stick.
  lollipop: (
    <>
      <defs>
        <radialGradient id='lg-lolli-pop' cx='36%' cy='30%' r='72%'>
          <stop offset='0%' stopColor='#FDF2F8' />
          <stop offset='28%' stopColor='#F9A8D4' />
          <stop offset='70%' stopColor='#EC4899' />
          <stop offset='100%' stopColor='#831843' />
        </radialGradient>
        <linearGradient id='lg-lolli-stick' x1='30' y1='34' x2='34' y2='54' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#E2E8F0' />
          <stop offset='100%' stopColor='#94A3B8' />
        </linearGradient>
      </defs>
      <ellipse cx='32' cy='55' rx='12' ry='3' fill='#000' opacity='0.25' />
      <rect x='30' y='33' width='4' height='21' rx='2' fill='url(#lg-lolli-stick)' />
      <circle cx='32' cy='23' r='15' fill='url(#lg-lolli-pop)' />
      <path
        d='M32 23 C36 23 37 18.5 32 17 C25.5 15.5 21.5 21.5 24.5 26.5 C27.5 31.5 36 30 38 23.5 C40 16.5 31 11 24 15'
        stroke='#FDF2F8'
        strokeWidth='2.4'
        strokeLinecap='round'
        fill='none'
        opacity='0.75'
      />
      <ellipse cx='26' cy='16' rx='4.5' ry='2' fill='#fff' opacity='0.55' transform='rotate(-30 26 16)' />
      {/* Ribbon */}
      <path d='M32 33 l-7 -5 v9 l7 -2 Z' fill='#F472B6' />
      <path d='M32 33 l7 -5 v9 l-7 -2 Z' fill='#EC4899' />
      <circle cx='32' cy='33.5' r='2.2' fill='#FBCFE8' />
    </>
  ),

  // 3D golden star with a "Lucky" sash.
  lucky_star: (
    <>
      <defs>
        <linearGradient id='lg-star-gold' x1='14' y1='10' x2='50' y2='54' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#FEF9C3' />
          <stop offset='35%' stopColor='#FDE047' />
          <stop offset='70%' stopColor='#F59E0B' />
          <stop offset='100%' stopColor='#B45309' />
        </linearGradient>
      </defs>
      <circle cx='32' cy='31' r='21' fill='#FACC15' opacity='0.14' />
      <ellipse cx='32' cy='55' rx='14' ry='3' fill='#000' opacity='0.22' />
      <polygon
        points='32,6 39,23 57,24 43,35 48,53 32,43 16,53 21,35 7,24 25,23'
        fill='url(#lg-star-gold)'
      />
      <polygon points='32,6 39,23 32,31 25,23' fill='#FFFBEB' opacity='0.5' />
      <polygon points='32,31 43,35 32,43 21,35' fill='#D97706' opacity='0.35' />
      <g transform='rotate(-16 32 32)'>
        <rect x='11' y='28' width='42' height='9' rx='4.5' fill='#7C2D12' />
        <rect x='11' y='28' width='42' height='4' rx='2' fill='#9A3412' />
        <text
          x='32'
          y='35'
          textAnchor='middle'
          fontSize='6'
          fontWeight='900'
          letterSpacing='1'
          fill='#FEF3C7'
        >
          LUCKY
        </text>
      </g>
      <ellipse cx='26' cy='17' rx='4' ry='1.8' fill='#fff' opacity='0.6' transform='rotate(-28 26 17)' />
    </>
  ),

  // Lime-green 3D blaster with a violet reservoir tank.
  bubble_gun: (
    <>
      <defs>
        <linearGradient id='lg-gun-body' x1='10' y1='32' x2='44' y2='54' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#D9F99D' />
          <stop offset='45%' stopColor='#84CC16' />
          <stop offset='100%' stopColor='#3F6212' />
        </linearGradient>
        <linearGradient id='lg-gun-barrel' x1='38' y1='31' x2='54' y2='38' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#BEF264' />
          <stop offset='100%' stopColor='#65A30D' />
        </linearGradient>
        <radialGradient id='lg-bubble-tank' cx='36%' cy='30%' r='72%'>
          <stop offset='0%' stopColor='#F5F3FF' />
          <stop offset='35%' stopColor='#C4B5FD' />
          <stop offset='80%' stopColor='#7C3AED' />
          <stop offset='100%' stopColor='#3B0764' />
        </radialGradient>
      </defs>
      <ellipse cx='32' cy='56' rx='17' ry='3' fill='#000' opacity='0.22' />
      {/* Tank behind the body */}
      <circle cx='43' cy='25' r='10' fill='url(#lg-bubble-tank)' />
      <circle cx='43' cy='25' r='10' fill='none' stroke='#DDD6FE' strokeWidth='1' opacity='0.8' />
      <ellipse cx='39.5' cy='21' rx='3.5' ry='2' fill='#fff' opacity='0.6' transform='rotate(-30 39.5 21)' />
      {/* Floating bubbles */}
      <circle cx='30' cy='11' r='4' fill='#A78BFA' opacity='0.55' />
      <circle cx='38' cy='6.5' r='2.8' fill='#C4B5FD' opacity='0.45' />
      <circle cx='23' cy='8' r='2.2' fill='#DDD6FE' opacity='0.5' />
      {/* Body */}
      <path d='M9 33 h27 a6 6 0 0 1 6 6 v6 a8 8 0 0 1 -8 8 h-17 a8 8 0 0 1 -8 -8 Z' fill='url(#lg-gun-body)' />
      <path d='M12 36 h20' stroke='#F7FEE7' strokeWidth='2' strokeLinecap='round' opacity='0.55' />
      {/* Barrel */}
      <rect x='36' y='30' width='17' height='8' rx='4' fill='url(#lg-gun-barrel)' />
      <circle cx='53' cy='34' r='4' fill='#A3E635' />
      <circle cx='53' cy='34' r='1.6' fill='#365314' opacity='0.6' />
      {/* Muzzle bubbles */}
      <circle cx='58' cy='25' r='3.5' fill='#E9D5FF' opacity='0.85' />
      <circle cx='60' cy='32.5' r='2.2' fill='#DDD6FE' opacity='0.7' />
      {/* Trigger + grip */}
      <path d='M23 51 q0 6 -6 6.5' stroke='#65A30D' strokeWidth='3' fill='none' strokeLinecap='round' />
      <rect x='13' y='37' width='4' height='11' rx='2' fill='#fff' opacity='0.35' />
    </>
  ),

  // Translucent cyan/ice-blue 3D high heel with a butterfly accent.
  crystal_shoes: (
    <>
      <defs>
        <linearGradient id='lg-shoe-body' x1='12' y1='26' x2='50' y2='50' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#ECFEFF' />
          <stop offset='45%' stopColor='#67E8F9' />
          <stop offset='100%' stopColor='#0E7490' />
        </linearGradient>
      </defs>
      <circle cx='32' cy='34' r='20' fill='#22D3EE' opacity='0.12' />
      <ellipse cx='32' cy='53' rx='16' ry='3.2' fill='#000' opacity='0.22' />
      {/* Heel */}
      <path d='M40 42 l4.5 10 h-6 l-2.5 -9 Z' fill='#22D3EE' opacity='0.9' />
      <path d='M40 42 l1.5 10 h-1.5 l-2.5 -9 Z' fill='#A5F3FC' opacity='0.8' />
      {/* Shoe body */}
      <path d='M11 44 C18 30 31 24 43 30 C49 33 52.5 38 53 44 Z' fill='url(#lg-shoe-body)' />
      <path d='M11 44 h42 a3 3 0 0 1 0 6 h-42 a3 3 0 0 1 0 -6 Z' fill='#67E8F9' opacity='0.9' />
      <path d='M13 45 h38' stroke='#CFFAFE' strokeWidth='1.2' opacity='0.9' />
      {/* Strap */}
      <path d='M22 36 q10 -5 19 3' stroke='#ECFEFF' strokeWidth='2.4' fill='none' strokeLinecap='round' />
      {/* Butterfly */}
      <g transform='translate(46 19)'>
        <path
          d='M0 0 C-6 -6 -10 2 0 4 C-10 6 -6 12 0 6 C6 12 10 6 0 4 C10 2 6 -6 0 0 Z'
          fill='#E0F2FE'
          opacity='0.95'
        />
        <rect x='-0.8' y='-1' width='1.6' height='7' rx='0.8' fill='#7DD3FC' />
      </g>
      <path d='M18 28 l1 3 M22 25 l0.6 3' stroke='#ECFEFF' strokeWidth='1.2' strokeLinecap='round' opacity='0.9' />
    </>
  ),

  // Faceted violet/magenta 3D quartz cluster.
  crystal: (
    <>
      <defs>
        <linearGradient id='lg-crystal-a' x1='24' y1='6' x2='38' y2='54' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#F5D0FE' />
          <stop offset='45%' stopColor='#C084FC' />
          <stop offset='100%' stopColor='#6D28D9' />
        </linearGradient>
        <linearGradient id='lg-crystal-b' x1='12' y1='22' x2='26' y2='54' gradientUnits='userSpaceOnUse'>
          <stop offset='0%' stopColor='#FBCFE8' />
          <stop offset='50%' stopColor='#F472B6' />
          <stop offset='100%' stopColor='#9D174D' />
        </linearGradient>
      </defs>
      <circle cx='32' cy='30' r='20' fill='#A855F7' opacity='0.12' />
      <ellipse cx='32' cy='55' rx='16' ry='3' fill='#000' opacity='0.25' />
      {/* Left shard */}
      <polygon points='18,22 24,34 22,54 14,54 12,36' fill='url(#lg-crystal-b)' />
      <polygon points='18,22 22,36 14,54 12,36' fill='#fff' opacity='0.18' />
      {/* Right shard */}
      <polygon points='46,18 52,34 50,54 42,54 40,36' fill='url(#lg-crystal-a)' opacity='0.92' />
      <polygon points='46,18 49,36 42,54 40,36' fill='#fff' opacity='0.16' />
      {/* Center shard */}
      <polygon points='32,6 38,26 34,54 28,54 24,26' fill='url(#lg-crystal-a)' />
      <polygon points='32,6 30,30 34,30' fill='#FDF4FF' opacity='0.55' />
      <polygon points='32,6 24,26 28,54 32,30' fill='#fff' opacity='0.12' />
      {/* Facet sparkle */}
      <path d='M32 14 l1.2 3.4 L36.6 18.6 l-3.4 1.2 L32 23.2 l-1.2 -3.4 L27.4 18.6 l3.4 -1.2 Z' fill='#FDF4FF' opacity='0.85' />
    </>
  ),
};

export const LUCKY_GIFT_ART_IDS = Object.keys(ART) as LuckyGiftArtId[];

export const hasLuckyGift3DArt = (giftId: string): giftId is LuckyGiftArtId =>
  Object.prototype.hasOwnProperty.call(ART, giftId);

interface LuckyGift3DArtProps {
  giftId: string;
  /** Square pixel size of the artwork. */
  size?: number;
  className?: string;
}

/** Reusable 3D lucky-gift artwork: perspective tilt, float and drop shadow. */
export const LuckyGift3DArt: React.FC<LuckyGift3DArtProps> = ({
  giftId,
  size = 40,
  className = '',
}) => {
  if (!hasLuckyGift3DArt(giftId)) return null;
  return (
    <span
      aria-hidden='true'
      className={`pointer-events-none inline-block shrink-0 ${className}`}
      style={{ width: size, height: size, perspective: 240 }}
    >
      <span
        className='lucky-gift-bob block h-full w-full'
        style={{ transformStyle: 'preserve-3d' }}
      >
        <svg
          viewBox='0 0 64 64'
          className='h-full w-full'
          style={{
            transform: 'rotateX(10deg) rotateY(-12deg)',
            filter: 'drop-shadow(0 5px 8px rgba(0, 0, 0, 0.45))',
          }}
        >
          {ART[giftId]}
        </svg>
      </span>
    </span>
  );
};
