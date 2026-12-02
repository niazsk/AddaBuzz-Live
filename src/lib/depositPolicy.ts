export const WALLET_POLICY = {
  currencies: ['COIN', 'DIAMOND'] as const,
  noTopUp: true,
  noRealMoneyPayments: true,
  maxGuestSeats: 8,
} as const;

export const DEPOSIT_TERM_DAYS = 15;
export const DEPOSIT_REWARD_WINDOW_DAYS = 15;
export const DEPOSIT_BONUS_PERCENT = 10;
export const DEPOSIT_MIN_AMOUNT = 1000;
export const DEPOSIT_MAX_AMOUNT = 1000000;

export const AGENCY_SHARE_PERCENT = 10;
export const AGENCY_SHARE_VALIDITY_DAYS = 15;
export const AGENCY_SHARE_SUPER_AGENT_DEPOSIT = 800000;
export const AGENCY_SHARE_AGENT_DEPOSIT = 600000;

export const DEPOSIT_DAY_MS = 24 * 60 * 60 * 1000;

export type AgencyShareRole = 'SUPER_AGENT' | 'AGENT';

export interface DepositStatusInput {
  principalWithdrawn: boolean;
  rewardCredited: boolean;
  maturesAt: number;
  rewardWindowEndsAt: number;
}

export type DepositStatusLabel =
  | 'CLOSED'
  | 'LOCKED'
  | 'MATURED'
  | 'REWARD PENDING'
  | 'REWARD EXPIRED';

export function validateDepositAmount(
  amount: number,
  coinBalance: number
): { ok: true; amount: number } | { ok: false; title: string; message: string } {
  const normalized = Math.floor(Number(amount));
  if (!Number.isFinite(normalized) || normalized < DEPOSIT_MIN_AMOUNT) {
    return {
      ok: false,
      title: 'Minimum Amount',
      message: `Minimum deposit is ${DEPOSIT_MIN_AMOUNT.toLocaleString('en-US')} Coins.`,
    };
  }
  if (normalized > coinBalance) {
    return {
      ok: false,
      title: 'Insufficient Balance',
      message: 'You do not have enough coins in your wallet.',
    };
  }
  if (normalized > DEPOSIT_MAX_AMOUNT) {
    return {
      ok: false,
      title: 'Maximum Amount',
      message: `Maximum deposit is ${DEPOSIT_MAX_AMOUNT.toLocaleString('en-US')} Coins.`,
    };
  }
  return { ok: true, amount: normalized };
}

export function computeDepositReward(
  amount: number,
  bonusPercent: number = DEPOSIT_BONUS_PERCENT
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor((Math.floor(amount) * bonusPercent) / 100);
}

export function depositStatus(record: DepositStatusInput, now: number): DepositStatusLabel {
  if (record.principalWithdrawn) return 'CLOSED';
  if (now < record.maturesAt) return 'LOCKED';
  if (record.rewardCredited) return 'MATURED';
  return now <= record.rewardWindowEndsAt ? 'REWARD PENDING' : 'REWARD EXPIRED';
}

export function isRewardClaimable(record: DepositStatusInput, now: number): boolean {
  return (
    !record.rewardCredited &&
    !record.principalWithdrawn &&
    now >= record.maturesAt &&
    now <= record.rewardWindowEndsAt
  );
}

export function agencyShareThreshold(role: AgencyShareRole): number {
  return role === 'SUPER_AGENT'
    ? AGENCY_SHARE_SUPER_AGENT_DEPOSIT
    : AGENCY_SHARE_AGENT_DEPOSIT;
}

export function agencyShareWindowEndMs(createdAtMs: number): number {
  return createdAtMs + AGENCY_SHARE_VALIDITY_DAYS * DEPOSIT_DAY_MS;
}

export function computeAgencyShareAmounts(
  baseCoin: number,
  baseDiamond: number,
  percent: number = AGENCY_SHARE_PERCENT
): { shareCoin: number; shareDiamond: number } {
  const safeCoin = Number.isFinite(baseCoin) && baseCoin > 0 ? baseCoin : 0;
  const safeDiamond = Number.isFinite(baseDiamond) && baseDiamond > 0 ? baseDiamond : 0;
  return {
    shareCoin: Math.floor((safeCoin * percent) / 100),
    shareDiamond: Math.floor((safeDiamond * percent) / 100),
  };
}
