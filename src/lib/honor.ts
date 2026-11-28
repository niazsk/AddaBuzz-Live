import { WalletTransaction } from '../types/app';

// Level grows only from coins gifted: every 100,000 gifted coins = +5 levels.
// The gifted total is derived from the wallet ledger (sender debits) and kept
// in a monotonic localStorage high-water mark so the level never drops when
// older ledger rows age out of the loaded history.

export const LEVEL_GIFT_STEP = 100000;
export const LEVEL_STEP_GAIN = 5;

export const LEVEL_TITLES = [
  'Newcomer',
  'Supporter',
  'Patron',
  'Benefactor',
  'Celebrity',
  'Magnate',
  'Sovereign',
  'Legend',
];

export interface LevelProgress {
  level: number;
  title: string;
  giftedCoins: number;
  step: number;
  nextLevel: number;
  nextTitle: string;
  coinsToNextLevel: number;
  progressPercent: number;
}

export function computeLevel(giftedCoins: number): LevelProgress {
  const gifted = Math.max(0, Math.floor(giftedCoins));
  const step = Math.floor(gifted / LEVEL_GIFT_STEP);
  const within = gifted % LEVEL_GIFT_STEP;
  const level = 1 + step * LEVEL_STEP_GAIN;
  return {
    level,
    title: LEVEL_TITLES[Math.min(step, LEVEL_TITLES.length - 1)],
    giftedCoins: gifted,
    step,
    nextLevel: level + LEVEL_STEP_GAIN,
    nextTitle: LEVEL_TITLES[Math.min(step + 1, LEVEL_TITLES.length - 1)],
    coinsToNextLevel: LEVEL_GIFT_STEP - within,
    progressPercent: Math.round((within / LEVEL_GIFT_STEP) * 100),
  };
}

export interface LevelRung {
  level: number;
  title: string;
  minCoins: number;
}

/** Level ladder around the current step (always at least 5 rungs). */
export function levelLadder(step: number, extra = 3): LevelRung[] {
  const last = Math.max(4, step + extra);
  return Array.from({ length: last + 1 }, (_, i) => ({
    level: 1 + i * LEVEL_STEP_GAIN,
    title: LEVEL_TITLES[Math.min(i, LEVEL_TITLES.length - 1)],
    minCoins: i * LEVEL_GIFT_STEP,
  }));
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