import { GiftCatalogItem } from '../types/app';
import { randomUnit } from '../games/arcade/wallet';

/**
 * Poppo-style Lucky gifts: the sender buys a box at a fixed price and each
 * open reveals a random value (a multiplier of that price). Most opens
 * return a fraction, rare opens pay ×50 to ×520. The sender wins the
 * revealed value back as Coins; the recipient keeps 2% of it as Diamonds.
 */
export interface LuckyGiftBox extends GiftCatalogItem {
  tagline: string;
}

export const LUCKY_GIFTS: LuckyGiftBox[] = [
  {
    giftId: 'lucky_bag',
    name: 'Lucky Bag',
    currency: 'COIN',
    price: 200,
    accentHex: '#F0A92E',
    imageUrl: '/gifts/balloon_gift_box.png',
    effect: 'confetti',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_egg',
    name: 'Lucky Egg',
    currency: 'COIN',
    price: 1000,
    accentHex: '#FBE14A',
    imageUrl: '/gifts/mystery_firework.png',
    effect: 'fireworks',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_star',
    name: 'Lucky Star',
    currency: 'COIN',
    price: 5000,
    accentHex: '#7DD3FC',
    imageUrl: '/gifts/diamond_tree.png',
    effect: 'diamonds',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_bell',
    name: 'Lucky Bell',
    currency: 'COIN',
    price: 300,
    accentHex: '#F59E0B',
    imageUrl: '/gifts/blooming_ribbons.png',
    effect: 'confetti',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_clover',
    name: 'Lucky Clover',
    currency: 'COIN',
    price: 500,
    accentHex: '#22C55E',
    imageUrl: '/gifts/love_drop.png',
    effect: 'hearts',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_coin',
    name: 'Lucky Coin',
    currency: 'COIN',
    price: 700,
    accentHex: '#EAB308',
    imageUrl: '/gifts/happy_weekend.png',
    effect: 'stars',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_lantern',
    name: 'Lucky Lantern',
    currency: 'COIN',
    price: 900,
    accentHex: '#F97316',
    imageUrl: '/gifts/moonlight_flower.png',
    effect: 'glow',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_rainbow',
    name: 'Lucky Rainbow',
    currency: 'COIN',
    price: 1200,
    accentHex: '#A78BFA',
    imageUrl: '/gifts/fountain.png',
    effect: 'confetti',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_crown',
    name: 'Lucky Crown',
    currency: 'COIN',
    price: 1500,
    accentHex: '#FACC15',
    imageUrl: '/gifts/royal_crown.png',
    effect: 'stars',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_comet',
    name: 'Lucky Comet',
    currency: 'COIN',
    price: 2000,
    accentHex: '#38BDF8',
    imageUrl: '/gifts/fireworks.png',
    effect: 'fireworks',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_heart',
    name: 'Lucky Heart',
    currency: 'COIN',
    price: 2500,
    accentHex: '#F43F5E',
    imageUrl: '/gifts/beating_heart.png',
    effect: 'hearts',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_melody',
    name: 'Lucky Melody',
    currency: 'COIN',
    price: 3000,
    accentHex: '#C084FC',
    imageUrl: '/gifts/lovely_music.png',
    effect: 'notes',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_jet',
    name: 'Lucky Jet',
    currency: 'COIN',
    price: 4000,
    accentHex: '#60A5FA',
    imageUrl: '/gifts/private_jet.png',
    effect: 'streaks',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_yacht',
    name: 'Lucky Yacht',
    currency: 'COIN',
    price: 6000,
    accentHex: '#34D399',
    imageUrl: '/gifts/luxury_yacht.png',
    effect: 'aurora',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_castle',
    name: 'Lucky Castle',
    currency: 'COIN',
    price: 8000,
    accentHex: '#818CF8',
    imageUrl: '/gifts/galaxy_castle.png',
    effect: 'stars',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_lion',
    name: 'Lucky Lion',
    currency: 'COIN',
    price: 10000,
    accentHex: '#EAB308',
    imageUrl: '/gifts/golden_lion.png',
    effect: 'embers',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_phoenix',
    name: 'Lucky Phoenix',
    currency: 'COIN',
    price: 15000,
    accentHex: '#FB923C',
    imageUrl: '/gifts/phoenix_rise.png',
    effect: 'embers',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_dragon',
    name: 'Lucky Dragon',
    currency: 'COIN',
    price: 20000,
    accentHex: '#2DD4BF',
    imageUrl: '/gifts/aurora_dragon.png',
    effect: 'aurora',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_galaxy',
    name: 'Lucky Galaxy',
    currency: 'COIN',
    price: 30000,
    accentHex: '#A855F7',
    imageUrl: '/gifts/neon_drift.png',
    effect: 'streaks',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_diamond',
    name: 'Lucky Diamond',
    currency: 'COIN',
    price: 50000,
    accentHex: '#22D3EE',
    imageUrl: '/gifts/diamond_ring.png',
    effect: 'diamonds',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_treasure',
    name: 'Lucky Treasure',
    currency: 'COIN',
    price: 80000,
    accentHex: '#4ADE80',
    imageUrl: '/gifts/money_gun.png',
    effect: 'confetti',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_jackpot',
    name: 'Lucky Jackpot',
    currency: 'COIN',
    price: 100000,
    accentHex: '#FDE047',
    imageUrl: '/gifts/fireworks.png',
    effect: 'fireworks',
    tagline: 'Up to ×520',
  },
  {
    giftId: 'lucky_legend',
    name: 'Lucky Legend',
    currency: 'COIN',
    price: 200000,
    accentHex: '#EC4899',
    imageUrl: '/gifts/cyber_heart.png',
    effect: 'aurora',
    tagline: 'Up to ×520',
  },
];

export const LUCKY_BY_ID = new Map(LUCKY_GIFTS.map((box) => [box.giftId, box]));

export const LUCKY_MAX_MULTIPLIER = 520;
export const LUCKY_MIN_VALUE = 50;

/**
 * The value ladder lives on the server (functions/src/lucky.ts). The client
 * only displays results, so the weighted table is intentionally not shipped
 * here. Payouts scale with the box price up to x520 for every box, which keeps
 * the return-to-player rate uniform (~94.7%) instead of silently shrinking
 * the jackpot on expensive boxes.
 */

export type LuckyTier = 'small' | 'nice' | 'big' | 'mega' | 'jackpot';

/** True maximum win for a box, shown in the tray so the odds are honest. */
export function luckyMaxPayout(box: Pick<LuckyGiftBox, 'price'>): number {
  return box.price * LUCKY_MAX_MULTIPLIER;
}

export function luckyTier(multiplier: number): LuckyTier {
  if (multiplier >= LUCKY_MAX_MULTIPLIER) return 'jackpot';
  if (multiplier >= 50) return 'mega';
  if (multiplier >= 10) return 'big';
  if (multiplier >= 2) return 'nice';
  return 'small';
}

/** One server-authoritative open, returned by the `openLuckyGift` function. */
export interface LuckyOpenResult {
  value: number;
  multiplier: number;
  diamonds: number;
  tier: LuckyTier;
  coinBalance: number;
}

export const LUCKY_MAX_VALUE = 1_000_000;

// Weighted ladder, ~94.7% expected value (5.3% house edge). Percent weights.
const LUCKY_LADDER: Array<{ mult: number; weight: number }> = [
  { mult: 0.1, weight: 35 },
  { mult: 0.3, weight: 30 },
  { mult: 0.6, weight: 18 },
  { mult: 1, weight: 10 },
  { mult: 2, weight: 3.5 },
  { mult: 5, weight: 2 },
  { mult: 10, weight: 0.8 },
  { mult: 20, weight: 0.4 },
  { mult: 50, weight: 0.2 },
  { mult: 100, weight: 0.08 },
  { mult: 520, weight: 0.02 },
];

export type LuckyRoll = {
  multiplier: number;
  value: number;
  diamonds: number;
  tier: LuckyTier;
};

export function rollLucky(box: LuckyGiftBox): LuckyRoll {
  const roll = randomUnit() * 100;
  let acc = 0;
  let multiplier = LUCKY_LADDER[0].mult;
  for (const step of LUCKY_LADDER) {
    acc += step.weight;
    if (roll < acc) {
      multiplier = step.mult;
      break;
    }
  }
  const value = Math.min(
    LUCKY_MAX_VALUE,
    Math.max(50, Math.round((box.price * multiplier) / 50) * 50)
  );
  return {
    multiplier,
    value,
    diamonds: Math.floor(value / 50),
    tier: luckyTier(multiplier),
  };
}
