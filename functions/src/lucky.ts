import { randomInt } from 'node:crypto';

/**
 * Server-authoritative Lucky gift engine.
 *
 * The catalog and the weighted ladder are duplicated here on purpose: the
 * deployed bundle only uploads `functions/`, and prices/odds must never be
 * trusted from the client. Keep this list in sync with
 * `src/data/luckyGifts.ts` when a box is added or repriced.
 */

export interface LuckyBox {
  giftId: string;
  name: string;
  price: number;
}

export const LUCKY_BOXES: Record<string, LuckyBox> = {
  lucky_bag: { giftId: 'lucky_bag', name: 'Lucky Bag', price: 200 },
  lucky_bell: { giftId: 'lucky_bell', name: 'Lucky Bell', price: 300 },
  lucky_clover: { giftId: 'lucky_clover', name: 'Lucky Clover', price: 500 },
  lucky_coin: { giftId: 'lucky_coin', name: 'Lucky Coin', price: 700 },
  lucky_lantern: { giftId: 'lucky_lantern', name: 'Lucky Lantern', price: 900 },
  lucky_egg: { giftId: 'lucky_egg', name: 'Lucky Egg', price: 1000 },
  lucky_rainbow: { giftId: 'lucky_rainbow', name: 'Lucky Rainbow', price: 1200 },
  lucky_crown: { giftId: 'lucky_crown', name: 'Lucky Crown', price: 1500 },
  lucky_comet: { giftId: 'lucky_comet', name: 'Lucky Comet', price: 2000 },
  lucky_heart: { giftId: 'lucky_heart', name: 'Lucky Heart', price: 2500 },
  lucky_melody: { giftId: 'lucky_melody', name: 'Lucky Melody', price: 3000 },
  lucky_jet: { giftId: 'lucky_jet', name: 'Lucky Jet', price: 4000 },
  lucky_star: { giftId: 'lucky_star', name: 'Lucky Star', price: 5000 },
  lucky_yacht: { giftId: 'lucky_yacht', name: 'Lucky Yacht', price: 6000 },
  lucky_castle: { giftId: 'lucky_castle', name: 'Lucky Castle', price: 8000 },
  lucky_lion: { giftId: 'lucky_lion', name: 'Lucky Lion', price: 10000 },
  lucky_phoenix: { giftId: 'lucky_phoenix', name: 'Lucky Phoenix', price: 15000 },
  lucky_dragon: { giftId: 'lucky_dragon', name: 'Lucky Dragon', price: 20000 },
  lucky_galaxy: { giftId: 'lucky_galaxy', name: 'Lucky Galaxy', price: 30000 },
  lucky_diamond: { giftId: 'lucky_diamond', name: 'Lucky Diamond', price: 50000 },
  lucky_treasure: { giftId: 'lucky_treasure', name: 'Lucky Treasure', price: 80000 },
  lucky_jackpot: { giftId: 'lucky_jackpot', name: 'Lucky Jackpot', price: 100000 },
  lucky_legend: { giftId: 'lucky_legend', name: 'Lucky Legend', price: 200000 },
};

export const LUCKY_MAX_MULTIPLIER = 520;
export const LUCKY_MIN_VALUE = 50;

// Weighted ladder: ~94.7% expected value (5.3% house edge). Percent weights.
// The jackpot RTP stays constant for every box because payouts scale with the
// box price (no absolute coin cap), so an expensive box is not secretly worse.
const LADDER: ReadonlyArray<{ mult: number; weight: number }> = [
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

export type LuckyTier = 'small' | 'nice' | 'big' | 'mega' | 'jackpot';

export interface LuckyRoll {
  multiplier: number;
  value: number;
  diamonds: number;
  tier: LuckyTier;
}

export function luckyTier(multiplier: number): LuckyTier {
  if (multiplier >= LUCKY_MAX_MULTIPLIER) return 'jackpot';
  if (multiplier >= 50) return 'mega';
  if (multiplier >= 10) return 'big';
  if (multiplier >= 2) return 'nice';
  return 'small';
}

/** Cryptographically random unit interval [0, 1). */
function randomUnit(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

/**
 * Rolls a server-side outcome. Values are whole coins in multiples of 50 so
 * the 2% Diamond split (`value / 50`) is always an exact integer.
 */
export function rollLucky(price: number): LuckyRoll {
  const roll = randomUnit() * 100;
  let acc = 0;
  let multiplier = LADDER[0].mult;
  for (const step of LADDER) {
    acc += step.weight;
    if (roll < acc) {
      multiplier = step.mult;
      break;
    }
  }
  const value = Math.max(
    LUCKY_MIN_VALUE,
    Math.round((price * multiplier) / 50) * 50
  );
  return {
    multiplier,
    value,
    diamonds: Math.floor(value / 50),
    tier: luckyTier(multiplier),
  };
}

export function luckyBoxFor(giftId: unknown): LuckyBox | null {
  if (typeof giftId !== 'string') return null;
  return LUCKY_BOXES[giftId] ?? null;
}
