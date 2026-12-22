import { WalletTransaction } from '../types/app';

// ---------------------------------------------------------------------------
// User leveling (see user_level_system_rules.md)
// Level grows only from TOTAL CUMULATIVE coins gifted. Fixed thresholds for
// Level 1-7, then +1 level per 2,000,000 coins forever.
// ---------------------------------------------------------------------------

/** Fixed milestone coins for levels 1..7 (index = level - 1). */
export const LEVEL_THRESHOLDS = [0, 10_000, 25_000, 60_000, 100_000, 600_000, 1_800_000] as const;

/** Coins required for each additional level beyond Level 7. */
export const LEVEL_STEP_COINS = 2_000_000;

export const LEVEL_TITLES = [
  'Newcomer',        // L1
  'Supporter',       // L2
  'Patron',          // L3
  'Benefactor',      // L4
  'Celebrity',       // L5
  'Magnate',         // L6
  'Sovereign',       // L7
  'Legend',          // L8+
];

function titleFor(level: number): string {
  if (level <= LEVEL_TITLES.length) return LEVEL_TITLES[level - 1];
  return `${LEVEL_TITLES[LEVEL_TITLES.length - 1]} ${level - LEVEL_TITLES.length + 1}`;
}

export interface UserLevelInfo {
  totalCoinsGifted: number;
  currentLevel: number;
  nextLevel: number;
  /** Coins required for the next level (0 when already at the top tier). */
  coinsNeededForNextLevel: number;
  /** Progress toward the next level, 0-100 (float). */
  progressPercentage: number;
}

/** Coin floor of a level. */
export function levelFloor(level: number): number {
  if (level <= LEVEL_THRESHOLDS.length) return LEVEL_THRESHOLDS[level - 1];
  return LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1] + (level - LEVEL_THRESHOLDS.length) * LEVEL_STEP_COINS;
}

/**
 * Core helper: total cumulative coins gifted -> level + progress.
 * Negative / null / non-finite values safely default to Level 1.
 * Multi-level jumps (e.g. 0 -> 100,000 in one gift) land on Level 5 directly.
 */
export function calculateUserLevel(totalCoinsGifted: number): UserLevelInfo {
  const gifted = Number.isFinite(totalCoinsGifted) ? Math.max(0, Math.floor(totalCoinsGifted)) : 0;

  // Fixed thresholds (levels 1..7)
  let level = 1;
  for (let lv = LEVEL_THRESHOLDS.length; lv >= 1; lv -= 1) {
    if (gifted >= LEVEL_THRESHOLDS[lv - 1]) {
      level = lv;
      break;
    }
  }
  // Dynamic progression (level 8+)
  if (gifted >= LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1]) {
    const beyond = gifted - LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
    level = LEVEL_THRESHOLDS.length + Math.floor(beyond / LEVEL_STEP_COINS);
  }

  const floor = levelFloor(level);
  const nextLevel = level + 1;
  const nextFloor = levelFloor(nextLevel);
  const span = nextFloor - floor;
  const progressPercentage = span > 0 ? Math.min(100, Math.max(0, ((gifted - floor) / span) * 100)) : 100;

  return {
    totalCoinsGifted: gifted,
    currentLevel: level,
    nextLevel,
    coinsNeededForNextLevel: Math.max(0, nextFloor - gifted),
    progressPercentage,
  };
}

/** Backwards-compatible shape used by profile / honor / chat-badge UI. */
export interface LevelProgress {
  level: number;
  title: string;
  giftedCoins: number;
  /** Index of the milestone range (0-based); kept for the honor screen. */
  step: number;
  nextLevel: number;
  nextTitle: string;
  coinsToNextLevel: number;
  progressPercent: number;
}

export function computeLevel(giftedCoins: number): LevelProgress {
  const info = calculateUserLevel(giftedCoins);
  return {
    level: info.currentLevel,
    title: titleFor(info.currentLevel),
    giftedCoins: info.totalCoinsGifted,
    step: Math.max(0, info.currentLevel - 1),
    nextLevel: info.nextLevel,
    nextTitle: titleFor(info.nextLevel),
    coinsToNextLevel: info.coinsNeededForNextLevel,
    progressPercent: Math.round(info.progressPercentage),
  };
}

export interface LevelRung {
  level: number;
  title: string;
  minCoins: number;
}

/** Level ladder starting at the given level (always at least 5 rungs). */
export function levelLadder(fromLevel: number, extra = 3): LevelRung[] {
  const from = Math.max(1, Math.floor(fromLevel) || 1);
  const last = Math.max(from + 4, from + extra);
  return Array.from({ length: last - from + 1 }, (_, i) => {
    const level = from + i;
    return { level, title: titleFor(level), minCoins: levelFloor(level) };
  });
}

/** Coin milestone needed to reach the given level (null when out of range). */
export function thresholdForLevel(level: number): number | null {
  if (level < 1) return null;
  return levelFloor(level);
}

/** Coins actually spent on gifts (sender debits) in the loaded wallet ledger. */
export function giftedCoins(transactions: WalletTransaction[]): number {
  return transactions
    .filter(
      (tx) =>
        tx.direction === 'DEBIT' && tx.currency === 'COIN' && tx.reason.startsWith('Sent ')
    )
    .reduce((sum, tx) => sum + tx.amount, 0);
}

const giftedHighWaterKey = (uid: string) => `addabuzz.level.gifted.${uid}`;

export function trackedGiftedCoins(uid: string, transactions: WalletTransaction[]): number {
  const fromLedger = giftedCoins(transactions);
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(giftedHighWaterKey(uid)) ?? 0) || 0;
  } catch {
    /* ignore */
  }
  const total = Math.max(stored, fromLedger);
  if (total > stored) {
    try {
      localStorage.setItem(giftedHighWaterKey(uid), String(total));
    } catch {
      /* ignore quota */
    }
  }
  return total;
}

/**
 * Immediate high-water bump right after a successful gift transaction so the
 * level re-checks without waiting for the ledger/transaction state to refresh.
 */
export function recordGiftedCoins(uid: string, coins: number): void {
  if (!uid || !Number.isFinite(coins) || coins <= 0) return;
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(giftedHighWaterKey(uid)) ?? 0) || 0;
  } catch {
    /* ignore */
  }
  const total = stored + Math.floor(coins);
  try {
    localStorage.setItem(giftedHighWaterKey(uid), String(total));
  } catch {
    /* ignore quota */
  }
}

/** Level for the user right now (ledger + high-water). */
export function currentUserLevel(uid: string, transactions: WalletTransaction[]): number {
  return calculateUserLevel(trackedGiftedCoins(uid, transactions)).currentLevel;
}

/**
 * Server-backed level source: the cumulative `users/{uid}.giftedCoins` wins;
 * the device ledger/high-water is only a fallback for offline or pre-backfill
 * data. Same number on every device once the server value exists.
 */
export function effectiveGiftedCoins(
  profile: { giftedCoins?: number } | null | undefined,
  uid: string,
  transactions: WalletTransaction[]
): number {
  const server = Math.max(0, Math.floor(Number(profile?.giftedCoins ?? 0)) || 0);
  return Math.max(server, trackedGiftedCoins(uid, transactions));
}

export interface HonorInput {
  followers: number;
  visitors: number;
  diamonds: number;
  coins: number;
}

export interface HonorBadge {
  id: string;
  label: string;
  detail: string;
  unlocked: boolean;
}

export function honorBadges(input: HonorInput, isCreator: boolean): HonorBadge[] {
  return [
    {
      id: 'creator',
      label: 'Creator',
      detail: 'Agent, host or live room creator',
      unlocked: isCreator,
    },
    {
      id: 'follow_100',
      label: 'Rising Star',
      detail: '100 followers',
      unlocked: input.followers >= 100,
    },
    {
      id: 'follow_1000',
      label: 'Community Leader',
      detail: '1,000 followers',
      unlocked: input.followers >= 1000,
    },
    {
      id: 'follow_10000',
      label: 'Superstar',
      detail: '10,000 followers',
      unlocked: input.followers >= 10000,
    },
    {
      id: 'visitors_100',
      label: 'Popular Profile',
      detail: '100 profile visitors',
      unlocked: input.visitors >= 100,
    },
    {
      id: 'visitors_1000',
      label: 'Spotlight',
      detail: '1,000 profile visitors',
      unlocked: input.visitors >= 1000,
    },
    {
      id: 'diamonds_1000',
      label: 'Diamond Member',
      detail: '1,000 Diamonds in your wallet',
      unlocked: input.diamonds >= 1000,
    },
    {
      id: 'diamonds_10000',
      label: 'Diamond Elite',
      detail: '10,000 Diamonds in your wallet',
      unlocked: input.diamonds >= 10000,
    },
  ];
}

/** Ledger entries for gifts you sent — the activity that grows the level. */
export function giftActivity(transactions: WalletTransaction[]): WalletTransaction[] {
  return transactions.filter(
    (tx) => tx.direction === 'DEBIT' && tx.currency === 'COIN' && tx.reason.startsWith('Sent ')
  );
}