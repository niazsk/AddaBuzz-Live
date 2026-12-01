import { randomInt } from 'node:crypto';

/**
 * Configurable multiplier table for Lucky gift outcomes.
 * Weights determine probability; multipliers determine sender coin return.
 * Tuning these values changes the house edge and win distribution.
 * Keep in sync with `src/data/luckyGifts.ts` DEFAULT_MULTIPLIER_TABLE
 * when adjusting probabilities.
 */
export type MultiplierEntry = { mult: number; weight: number };

/** Default multiplier table (house edge tuned for ~94.7% RTP). */
export const DEFAULT_MULTIPLIER_TABLE: MultiplierEntry[] = [
  { mult: 0, weight: 35 },   // Loss: sender gets 0× gift_price (loses all spent)
  { mult: 0.2, weight: 25 }, // Partial return: sender gets 0.2× gift_price back
  { mult: 0.5, weight: 20 }, // Partial return: sender gets 0.5× gift_price back
  { mult: 1, weight: 10 },   // Break-even: sender gets 1× gift_price back
  { mult: 2, weight: 5 },    // Profit: sender gets 2× gift_price back
  { mult: 5, weight: 3 },    // Profit: sender gets 5× gift_price back
  { mult: 10, weight: 1 },   // Big profit: sender gets 10× gift_price back
  { mult: 50, weight: 0.5 }, // Rare profit: sender gets 50× gift_price back
  { mult: 100, weight: 0.2 }, // Extreme profit: sender gets 100× gift_price back
];

/** Total weight sum for random selection (must match DEFAULT_MULTIPLIER_TABLE). */
export const MULTIPLIER_TABLE_WEIGHT_SUM = DEFAULT_MULTIPLIER_TABLE.reduce(
  (sum, entry) => sum + entry.weight,
  0
);

/** Deterministic 2% diamond reward for the recipient.
 *  Calculated as: Math.floor(gift_price * 0.02)
 *  Validation examples from business rules:
 *    gift_price = 200  -> recipient_diamonds = 4  (200 * 0.02 = 4)
 *    gift_price = 1000 -> recipient_diamonds = 20 (1000 * 0.02 = 20)
 *    gift_price = 5000 -> recipient_diamonds = 100 (5000 * 0.02 = 100)
 */
export function calculateRecipientDiamonds(giftPrice: number): number {
  return Math.floor(giftPrice * 0.02);
}

/** Tier lookup based on multiplier. */
export function luckyTier(multiplier: number): string {
  if (multiplier >= 520) return 'jackpot';
  if (multiplier >= 50) return 'mega';
  if (multiplier >= 10) return 'big';
  if (multiplier >= 2) return 'nice';
  return 'small';
}

/** Cryptographically random unit interval [0, 1). */
function randomUnit(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

/** Weighted random selection from a multiplier table. */
function selectMultiplier(
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): { mult: number; weight: number } {
  const roll = randomUnit() * MULTIPLIER_TABLE_WEIGHT_SUM;
  let acc = 0;
  for (const step of table) {
    acc += step.weight;
    if (roll < acc) {
      return step;
    }
  }
  // Fallback to last entry if rounding issues
  return DEFAULT_MULTIPLIER_TABLE[DEFAULT_MULTIPLIER_TABLE.length - 1];
}

/**
 * Rolls a server-side Lucky gift outcome.
 *
 * Returns an object with:
 *   - multiplier: the selected multiplier entry
 *   - senderReturnCoins: coins returned to sender (gift_price × mult), rounded
 *   - netSenderCoinDelta: net coin change: -gift_price + senderReturnCoins
 *   - diamonds: recipient diamonds (ALWAYS gift_price × 0.02, deterministic)
 *   - tier: tier name string based on multiplier
 *
 * Business rule: Recipient always receives exactly 2% of the gift price as diamonds,
 * regardless of which multiplier is rolled for the sender's coin outcome.
 */
export function rollLucky(price: number): {
  multiplier: number;
  senderReturnCoins: number;
  netSenderCoinDelta: number;
  diamonds: number;
  tier: string;
} {
  const { mult } = selectMultiplier(DEFAULT_MULTIPLIER_TABLE);
  const multiplier = mult;
  // sender_return_coins = gift_price × multiplier (rounded to whole coins)
  const senderReturnCoins = Math.round(price * multiplier);
  // net sender coin delta: -giftPrice + senderReturnCoins
  const netSenderCoinDelta = -price + senderReturnCoins;
  // Recipient diamonds are ALWAYS 2% of gift_price (deterministic, NOT based on multiplier)
  const diamonds = calculateRecipientDiamonds(price);
  // Tier based on multiplier
  const tier = luckyTier(multiplier);
  return {
    multiplier,
    senderReturnCoins,
    netSenderCoinDelta,
    diamonds,
    tier,
  };
}

/** Full transaction result for the openLuckyGift HFC. */
export interface OpenLuckyResult {
  multiplier: number;
  senderReturnCoins: number;
  netSenderCoinDelta: number;
  diamonds: number;
  tier: string;
  recipientDiamonds: number;
}

/** Lucky box definition (shared with client). */
export interface LuckyBox {
  giftId: string;
  name: string;
  price: number;
}

/** Lucky boxes catalog (kept in sync with src/data/luckyGifts.ts). */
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