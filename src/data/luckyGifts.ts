/**
 * Lucky gift box catalog.
 * Keeps original exports for backward compatibility with LiveRoomView.tsx,
 * firestoreService.ts, and other modules.
 */
import type { GiftCatalogItem as AppGiftCatalogItem } from '../types/app';

export type LuckyTier = 'small' | 'nice' | 'big' | 'mega' | 'jackpot';

/** Gift box type - kept for backward compatibility. */
export type LuckyGiftBox = {
  giftId: string;
  name: string;
  price: number;
  accentHex?: string;
  imageUrl?: string;
  effect?: string;
  /** Marked for the 3D-art lucky set (art in LuckyGift3DArt.tsx). */
  isLucky?: boolean;
};

/** Original lucky box catalog - kept for backward compatibility.
 *  Artwork (imageUrl/accentHex/effect) is required so the Lucky tab in the
 *  live room can render each box icon. */
const ALL_LUCKY_GIFTS: Record<string, LuckyGiftBox> = {
  kiss: { giftId: 'kiss', name: 'Kiss', price: 100, accentHex: '#E11D48', effect: 'hearts', isLucky: true },
  rose: { giftId: 'rose', name: 'Rose', price: 100, accentHex: '#F43F5E', effect: 'petals', isLucky: true },
  applause: { giftId: 'applause', name: 'Applause', price: 200, accentHex: '#F59E0B', effect: 'burst', isLucky: true },
  lollipop: { giftId: 'lollipop', name: 'Lollipop', price: 250, accentHex: '#EC4899', effect: 'confetti', isLucky: true },
  bubble_gun: { giftId: 'bubble_gun', name: 'Bubble Gun', price: 2000, accentHex: '#84CC16', effect: 'confetti', isLucky: true },
  crystal_shoes: { giftId: 'crystal_shoes', name: 'Crystal Shoes', price: 2000, accentHex: '#22D3EE', effect: 'glow', isLucky: true },
  crystal: { giftId: 'crystal', name: 'Crystal', price: 2000, accentHex: '#A855F7', effect: 'diamonds', isLucky: true },
  lucky_star: { giftId: 'lucky_star', name: 'Lucky Star', price: 500, accentHex: '#7DD3FC', imageUrl: '/gifts/diamond_tree.png', effect: 'diamonds', isLucky: true },
  lucky_yacht: { giftId: 'lucky_yacht', name: 'Lucky Yacht', price: 6000, accentHex: '#34D399', imageUrl: '/gifts/luxury_yacht.png', effect: 'aurora' },
  lucky_castle: { giftId: 'lucky_castle', name: 'Lucky Castle', price: 8000, accentHex: '#818CF8', imageUrl: '/gifts/galaxy_castle.png', effect: 'stars' },
  lucky_lion: { giftId: 'lucky_lion', name: 'Lucky Lion', price: 10000, accentHex: '#EAB308', imageUrl: '/gifts/golden_lion.png', effect: 'embers' },
  lucky_phoenix: { giftId: 'lucky_phoenix', name: 'Lucky Phoenix', price: 15000, accentHex: '#FB923C', imageUrl: '/gifts/phoenix_rise.png', effect: 'embers' },
  lucky_dragon: { giftId: 'lucky_dragon', name: 'Lucky Dragon', price: 20000, accentHex: '#2DD4BF', imageUrl: '/gifts/aurora_dragon.png', effect: 'aurora' },
  lucky_galaxy: { giftId: 'lucky_galaxy', name: 'Lucky Galaxy', price: 30000, accentHex: '#A855F7', imageUrl: '/gifts/neon_drift.png', effect: 'streaks' },
  lucky_diamond: { giftId: 'lucky_diamond', name: 'Lucky Diamond', price: 50000, accentHex: '#22D3EE', imageUrl: '/gifts/diamond_ring.png', effect: 'diamonds' },
  lucky_treasure: { giftId: 'lucky_treasure', name: 'Lucky Treasure', price: 80000, accentHex: '#4ADE80', imageUrl: '/gifts/money_gun.png', effect: 'confetti' },
  lucky_jackpot: { giftId: 'lucky_jackpot', name: 'Lucky Jackpot', price: 100000, accentHex: '#FDE047', imageUrl: '/gifts/fireworks.png', effect: 'fireworks' },
  lucky_legend: { giftId: 'lucky_legend', name: 'Lucky Legend', price: 200000, accentHex: '#EC4899', imageUrl: '/gifts/cyber_heart.png', effect: 'aurora' },
};

// Lucky tab shows only boxes priced at or below 5,000 coins.
export const LUCKY_GIFTS: Record<string, LuckyGiftBox> = Object.fromEntries(
  Object.entries(ALL_LUCKY_GIFTS).filter(([, box]) => box.price <= 5000)
);

/** Original LUCKY_MAX_MULTIPLIER - kept for backward compatibility. */
export const LUCKY_MAX_MULTIPLIER = 520;

/** Original LUCKY_MIN_VALUE - kept for backward compatibility. */
export const LUCKY_MIN_VALUE = 50;

/** Original LUCKY_MAX_VALUE - kept for backward compatibility. */
export const LUCKY_MAX_VALUE = 1_000_000;

/** Original weighted ladder - kept for backward compatibility. */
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

/** Original rollLucky - kept for backward compatibility. */
export function luckyTier(multiplier: number): LuckyTier {
  if (multiplier >= 100) return 'jackpot';
  if (multiplier >= 10) return 'mega';
  if (multiplier >= 2) return 'big';
  if (multiplier >= 0.5) return 'nice';
  return 'small';
}

/** Original luckyMaxPayout - kept for backward compatibility. */
export function luckyMaxPayout(box: { price: number }): number {
  return box.price * LUCKY_MAX_MULTIPLIER;
}

/** Original rollLucky - kept for backward compatibility. */
export function rollLucky(box: { price: number }): {
  multiplier: number;
  value: number;
  diamonds: number;
  tier: LuckyTier;
} {
  const roll = Math.random() * 100;
  let acc = 0;
  let multiplier = LUCKY_LADDER[0].mult;
  for (const step of LUCKY_LADDER) {
    acc += step.weight;
    if (roll < acc) {
      multiplier = step.mult;
      break;
    }
  }
  const value = Math.min(LUCKY_MAX_VALUE, Math.max(50, Math.round((box.price * multiplier) / 50) * 50));
  return {
    multiplier,
    value,
    diamonds: Math.floor(value / 50),
    tier: luckyTier(multiplier),
  };
}

/** Original LUCKY_BY_ID - kept for backward compatibility.
 *  Populated so room chat / gift-effect overlays can resolve Lucky artwork. */
export const LUCKY_BY_ID: Record<string, AppGiftCatalogItem & {
  tier: LuckyTier;
  label: string;
}> = Object.fromEntries(
  Object.values(ALL_LUCKY_GIFTS).map((box) => [
    box.giftId,
    {
      giftId: box.giftId,
      name: box.name,
      currency: 'COIN' as const,
      price: box.price,
      accentHex: box.accentHex ?? '#F59E0B',
      imageUrl: box.imageUrl ?? '/gifts/balloon_gift_box.png',
      effect: (box.effect ?? 'burst') as AppGiftCatalogItem['effect'],
      tier: 'small' as LuckyTier,
      label: box.name,
    },
  ])
);

/** Original GIFT_BY_ID - kept for backward compatibility.
 *  Populated so any code importing it from here resolves Lucky artwork too. */
export const GIFT_BY_ID: Record<string, LuckyGiftBox> = Object.fromEntries(
  Object.values(ALL_LUCKY_GIFTS).map((box) => [box.giftId, box])
);

/**
 * Result returned by the server-authoritative `openLuckyGift` callable.
 * `value` is a legacy alias of `senderReturnCoins`; `diamonds` is the
 * recipient's fixed 2% reward (identical to `recipientDiamondsAwarded`).
 */
export interface LuckyOpenResult {
  value: number;
  multiplier: number;
  senderReturnCoins: number;
  netSenderCoinDelta: number;
  diamonds: number;
  recipientDiamondsAwarded: number;
  tier: LuckyTier;
  isBonus: boolean;
  status: 'COMPLETED';
  coinBalance: number;
}

/**
 * Gift catalog item type - kept for backward compatibility.
 */
export type GiftCatalogItem = {
  giftId: string;
  name: string;
  price: number;
  accentHex?: string;
  imageUrl?: string;
  effect?: string;
};

/**
 * Configurable multiplier table for Lucky gift outcomes.
 * Weights determine probability; multipliers determine sender coin return.
 * Tuning these values changes the house edge and win distribution.
 * Keep in sync with the server-side lucky.ts DEFAULT_MULTIPLIER_TABLE
 * when adjusting probabilities.
 */
export type MultiplierEntry = { mult: number; weight: number };

/** Default multiplier table. Weights are relative; tune them here or override
 *  server-side with the `luckyConfig/multiplierTable` Firestore document. */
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
 *  Validation examples from business rules:
 *    gift_price = 200  -> recipient_diamonds = 4
 *    gift_price = 1000 -> recipient_diamonds = 20
 *    gift_price = 5000 -> recipient_diamonds = 100
 */
export function calculateRecipientDiamonds(giftPrice: number): number {
  if (!Number.isFinite(giftPrice) || giftPrice <= 0) return 0;
  return Math.floor(Math.floor(giftPrice) * 0.02);
}

/** Balance guard: the sender must be able to cover the FULL gift price. */
export function canAffordLucky(giftPrice: number, coinBalance: number): boolean {
  return (
    Number.isFinite(giftPrice) &&
    giftPrice > 0 &&
    Number.isFinite(coinBalance) &&
    coinBalance >= giftPrice
  );
}

/** Select a multiplier for a known roll unit in [0, 1). Pure and deterministic —
 *  the server uses the identical algorithm so tests can verify win/loss cases. */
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

/** Weighted random selection using a configurable table. */
export function selectMultiplier(
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): { mult: number; weight: number } {
  return selectMultiplierWithRoll(Math.random(), table);
}

/** Full deterministic Lucky outcome for a known roll unit. */
export interface LuckyOutcome {
  multiplier: number;
  senderReturnCoins: number;
  netSenderCoinDelta: number;
  recipientDiamonds: number;
  tier: LuckyTier;
  isBonus: boolean;
}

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

/** Lucky roll result including sender return coins and net delta (new). */
export interface LuckyRollV2 {
  multiplier: number;
  senderReturnCoins: number; // Coins returned to sender (giftPrice × mult, rounded)
  netSenderCoinDelta: number; // Net change: -giftPrice + senderReturnCoins
  diamonds: number; // Recipient diamonds (ALWAYS 2% of gift_price, deterministic)
  tier: LuckyTier;
}

/** Roll lucky with configurable table (new), returns senderReturnCoins and net delta.
 *  Recipient diamonds are ALWAYS calculated as gift_price × 0.02 (deterministic),
 *  independent of which multiplier is rolled for the sender.
 */
export function rollLuckyV2(
  box: { price: number },
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): LuckyRollV2 {
  const { mult } = selectMultiplier(table);
  const multiplier = mult;
  // sender_return_coins = gift_price × multiplier (rounded to whole coins)
  const senderReturnCoins = Math.round(box.price * multiplier);
  // Recipient diamonds are ALWAYS 2% of gift_price (deterministic, not based on multiplier)
  const diamonds = calculateRecipientDiamonds(box.price);
  // Net sender coin delta: -giftPrice + senderReturnCoins
  const netSenderCoinDelta = -box.price + senderReturnCoins;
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

/** Combined roll result - includes both original and new fields for compatibility. */
export interface LuckyRollCombined {
  /** Original value (for backward compatibility with chat comments, etc.) */
  value: number;
  /** Original multiplier (for backward compatibility) */
  multiplier: number;
  /** Original diamonds (for backward compatibility - may vary with multiplier) */
  diamonds: number;
  /** New: sender return coins based on configurable multiplier table */
  senderReturnCoins: number;
  /** New: net sender coin delta (-giftPrice + senderReturnCoins) */
  netSenderCoinDelta: number;
  /** New: recipient diamonds (ALWAYS 2% of gift_price, deterministic) */
  recipientDiamonds: number;
  /** Tier name */
  tier: LuckyTier;
}

/** Roll lucky combining original and new fields. */
export function rollLuckyCombined(
  box: { price: number },
  table: MultiplierEntry[] = DEFAULT_MULTIPLIER_TABLE
): LuckyRollCombined {
  // Use new roll for sender return coins and deterministic diamonds
  const newRoll = rollLuckyV2(box, table);
  // Also compute original roll for backward compatibility
  const originalRoll = rollLucky({ price: box.price });
  // Recipient diamonds from new system (deterministic 2%)
  const recipientDiamonds = newRoll.diamonds;
  // Net sender delta from new system
  const netSenderCoinDelta = newRoll.netSenderCoinDelta;
  // Sender return coins from new system
  const senderReturnCoins = newRoll.senderReturnCoins;
  // Value from original roll (for backward compat)
  const value = originalRoll.value;
  // Tier from new roll
  const tier = newRoll.tier;
  return {
    value,
    multiplier: originalRoll.multiplier,
    diamonds: originalRoll.diamonds,
    senderReturnCoins,
    netSenderCoinDelta,
    recipientDiamonds,
    tier,
  };
}