import { randomInt } from 'node:crypto';

/**
 * Lucky gift payout engine (server-authoritative).
 *
 * Business rules implemented here:
 *  - The sender pays the full gift price up front.
 *  - A weighted random multiplier decides how many coins come back.
 *  - The recipient ALWAYS receives floor(gift_price * 0.02) Diamonds,
 *    independent of the sender's multiplier.
 *
 * The multiplier table is data: edit DEFAULT_MULTIPLIER_TABLE or override it
 * with the `luckyConfig/multiplierTable` Firestore document. See
 * `resolveMultiplierTable()` below for the accepted document shape.
 */
export type LuckyTier = 'small' | 'nice' | 'big' | 'mega' | 'jackpot';

export type MultiplierEntry = { mult: number; weight: number };

/** Default multiplier table. Weights are relative, not percentages. */
export const DEFAULT_MULTIPLIER_TABLE: MultiplierEntry[] = [
  { mult: 0, weight: 35 }, // Loss: sender gets 0x back
  { mult: 0.2, weight: 25 }, // Partial return
  { mult: 0.5, weight: 20 }, // Partial return
  { mult: 1, weight: 10 }, // Break-even
  { mult: 2, weight: 5 }, // Profit
  { mult: 5, weight: 3 }, // Profit
  { mult: 10, weight: 1 }, // Big profit
  { mult: 50, weight: 0.5 }, // Jackpot-ish
  { mult: 100, weight: 0.2 }, // Extreme
];

export const MULTIPLIER_TABLE_WEIGHT_SUM = DEFAULT_MULTIPLIER_TABLE.reduce(
  (sum, entry) => sum + entry.weight,
  0
);

/** Recipient always gets 2% of the ORIGINAL gift price, floored to whole diamonds. */
export function calculateRecipientDiamonds(giftPrice: number): number {
  if (!Number.isFinite(giftPrice) || giftPrice <= 0) return 0;
  return Math.floor(Math.floor(giftPrice) * 0.02);
}

export function luckyTier(multiplier: number): LuckyTier {
  if (multiplier >= 100) return 'jackpot';
  if (multiplier >= 10) return 'mega';
  if (multiplier >= 2) return 'big';
  if (multiplier >= 0.5) return 'nice';
  return 'small';
}

/** Cryptographically random unit interval [0, 1). */
function randomUnit(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

/** Select a multiplier for a given roll unit in [0, 1). Pure and deterministic. */
export function selectMultiplierWithRoll(
  rollUnit: number,
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): MultiplierEntry {
  const safeTable = table.length > 0 ? table : DEFAULT_MULTIPLIER_TABLE;
  const total = safeTable.reduce((sum, entry) => sum + entry.weight, 0);
  if (!Number.isFinite(total) || total <= 0) return safeTable[safeTable.length - 1];
  const clamped = Math.min(Math.max(Number.isFinite(rollUnit) ? rollUnit : 0, 0), 0.999999999);
  const point = clamped * total;
  let acc = 0;
  for (const step of safeTable) {
    acc += step.weight;
    if (point < acc) return step;
  }
  return safeTable[safeTable.length - 1];
}

/** Convenience wrapper that supplies a fresh cryptographic random unit. */
export function selectMultiplier(
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): MultiplierEntry {
  return selectMultiplierWithRoll(randomUnit(), table);
}

export interface LuckyOutcome {
  multiplier: number;
  senderReturnCoins: number;
  netSenderCoinDelta: number;
  recipientDiamonds: number;
  tier: LuckyTier;
  isBonus: boolean;
}

/** Pure outcome calculation for a known roll unit — used by the callable and tests. */
export function computeLuckyOutcome(
  giftPrice: number,
  rollUnit: number,
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): LuckyOutcome {
  const price = Number.isFinite(giftPrice) && giftPrice > 0 ? Math.floor(giftPrice) : 0;
  const { mult } = selectMultiplierWithRoll(rollUnit, table);
  const senderReturnCoins = Math.round(price * mult);
  return {
    multiplier: mult,
    senderReturnCoins,
    netSenderCoinDelta: -price + senderReturnCoins,
    recipientDiamonds: calculateRecipientDiamonds(price),
    tier: luckyTier(mult),
    isBonus: senderReturnCoins > price,
  };
}

export interface LuckyRoll extends LuckyOutcome {
  /** Legacy alias for senderReturnCoins, kept for older clients. */
  value: number;
}

/** Roll a fresh server-side outcome. */
export function rollLucky(
  giftPrice: number,
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): LuckyRoll {
  const outcome = computeLuckyOutcome(giftPrice, randomUnit(), table);
  return { ...outcome, value: outcome.senderReturnCoins };
}

/** Validate a Firestore config document into a usable multiplier table. */
export function resolveMultiplierTable(data: unknown): MultiplierEntry[] {
  const raw = (data as { entries?: unknown; table?: unknown } | null)?.entries ??
    (data as { table?: unknown } | null)?.table;
  if (!Array.isArray(raw)) return DEFAULT_MULTIPLIER_TABLE;
  const entries = raw
    .filter((item): item is MultiplierEntry =>
      Boolean(
        item &&
          typeof item === 'object' &&
          Number.isFinite((item as MultiplierEntry).mult) &&
          (item as MultiplierEntry).mult >= 0 &&
          Number.isFinite((item as MultiplierEntry).weight) &&
          (item as MultiplierEntry).weight > 0
      )
    )
    .map((item) => ({ mult: Number(item.mult), weight: Number(item.weight) }))
    .slice(0, 32);
  return entries.length > 0 ? entries : DEFAULT_MULTIPLIER_TABLE;
}

export interface LuckyBox {
  giftId: string;
  name: string;
  price: number;
}

/** Lucky boxes catalog (kept in sync with src/data/luckyGifts.ts). */
export const LUCKY_BOXES: Record<string, LuckyBox> = {
  kiss: { giftId: 'kiss', name: 'Kiss', price: 100 },
  rose: { giftId: 'rose', name: 'Rose', price: 100 },
  applause: { giftId: 'applause', name: 'Applause', price: 200 },
  lollipop: { giftId: 'lollipop', name: 'Lollipop', price: 250 },
  bubble_gun: { giftId: 'bubble_gun', name: 'Bubble Gun', price: 2000 },
  crystal_shoes: { giftId: 'crystal_shoes', name: 'Crystal Shoes', price: 2000 },
  crystal: { giftId: 'crystal', name: 'Crystal', price: 2000 },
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
  lucky_star: { giftId: 'lucky_star', name: 'Lucky Star', price: 500 },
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

export function luckyBoxFor(giftId: unknown): LuckyBox | null {
  if (typeof giftId !== 'string') return null;
  return LUCKY_BOXES[giftId] ?? null;
}
