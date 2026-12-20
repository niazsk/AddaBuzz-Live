export const WALLET_POLICY = {
  currencies: ['COIN', 'DIAMOND'] as const,
  noTopUp: true,
  noRealMoneyPayments: true,
  maxGuestSeats: 8,
} as const;

// ===========================================================================
// Deposit Reward policy
//
// Everyone (SP / Agent / User): 15-day deposit vault. The accumulated deposit
// earns 10% Diamonds, credited automatically at maturity. A tier claim is added
// on top when the member has received the tier's minimum Diamond gifts and met
// the activity conditions (board time + daily activity).
//
// SP / Agent: 30-day agency term. SP and Agent deposit tiers gate the daily
// agency sub-commission they earn from their members' daily reward claims:
//   SP    -> Agent member: 5%   SP -> Host member: 10%
//   Agent -> Host member: 10%
// ===========================================================================
export const DEPOSIT_TERM_DAYS = 15;
export const DEPOSIT_REWARD_WINDOW_DAYS = 15;
export const AGENCY_DEPOSIT_TERM_DAYS = 30;
export const DEPOSIT_REWARD_PERCENT = 10;
// Legacy alias used by the deposit UI.
export const DEPOSIT_BONUS_PERCENT = DEPOSIT_REWARD_PERCENT;
export const DEPOSIT_MIN_AMOUNT = 1000;
export const DEPOSIT_MAX_AMOUNT = 1000000;

export const AGENCY_SHARE_PERCENT = 10;
export const AGENCY_SHARE_VALIDITY_DAYS = 30;

// Accumulated-deposit tiers (in Coins). Any tier unlocks the agency
// sub-commission; the level is recorded for display.
export const SP_DEPOSIT_TIERS = [800000, 1600000, 3200000, 6400000, 12800000] as const;
export const AGENT_DEPOSIT_TIERS = [600000, 1200000, 2400000, 4800000, 9600000] as const;
export const AGENCY_SHARE_SP_DEPOSIT = SP_DEPOSIT_TIERS[0];
export const AGENCY_SHARE_AGENT_DEPOSIT = AGENT_DEPOSIT_TIERS[0];

export const SP_AGENT_SHARE_PERCENT = 5;
export const SP_HOST_SHARE_PERCENT = 10;
export const AGENT_HOST_SHARE_PERCENT = 10;

// General deposit reward tiers: accumulated deposit -> minimum received
// Diamond gifts -> extra Diamond claim.
export const DEPOSIT_REWARD_TIERS = [
  { deposit: 200000, minGiftDiamonds: 300, claimDiamonds: 3000 },
  { deposit: 500000, minGiftDiamonds: 600, claimDiamonds: 7000 },
  { deposit: 1000000, minGiftDiamonds: 1000, claimDiamonds: 15000 },
] as const;

// Activity conditions for a tier claim.
// Broad Reward tier: the member must have watched the live board for at
// least 3 hours (180 board minutes) before the tier claim can fire.
export const BOARD_MIN_MINUTES = 180;
export const DAILY_ACTIVE_REQUIRED_MS = 3 * 60 * 60 * 1000;

export const DEPOSIT_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deposit term for a member: SP / Agent / BD Agent run the agency term
 * (30 days), everyone else (USER) runs the standard term (15 days).
 */
export function depositTermDays(accountType?: string | null): number {
  const t = String(accountType ?? '');
  return t === 'SP' || t === 'AGENT' || t === 'BD Agent'
    ? AGENCY_DEPOSIT_TERM_DAYS
    : DEPOSIT_TERM_DAYS;
}

/** Reward claim window follows the deposit term (legacy default: 15 days). */
export function depositRewardWindowDays(accountType?: string | null): number {
  return depositTermDays(accountType);
}

export type AgencyShareRole = 'SP' | 'AGENT';
export type AgencyShareSourceRole = 'AGENT' | 'HOST';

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

/** 10% of the deposited amount, rounded down to whole Diamonds. */
export function computeDepositReward(
  amount: number,
  bonusPercent: number = DEPOSIT_REWARD_PERCENT
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor((Math.floor(amount) * bonusPercent) / 100);
}

/** Highest deposit-reward tier reached by the accumulated deposit, if any. */
export function depositRewardTier(accumulatedDeposit: number) {
  const sorted = [...DEPOSIT_REWARD_TIERS].sort((a, b) => b.deposit - a.deposit);
  return sorted.find((tier) => accumulatedDeposit >= tier.deposit) ?? null;
}

/** Tier claim for a member: 0 unless gifts and activity conditions are met. */
export function depositTierClaim(input: {
  accumulatedDeposit: number;
  giftDiamondsReceived: number;
  boardMinutes: number;
  activeMsLast24h: number;
}): number {
  const tier = depositRewardTier(input.accumulatedDeposit);
  if (!tier) return 0;
  if (input.giftDiamondsReceived < tier.minGiftDiamonds) return 0;
  if (input.boardMinutes < BOARD_MIN_MINUTES) return 0;
  if (input.activeMsLast24h < DAILY_ACTIVE_REQUIRED_MS) return 0;
  return tier.claimDiamonds;
}

/** Agency deposit tier level (0 = not eligible, 1..5 = reached tier). */
export function agencyTierLevel(role: AgencyShareRole, accumulatedDeposit: number): number {
  const tiers = role === 'SP' ? SP_DEPOSIT_TIERS : AGENT_DEPOSIT_TIERS;
  let level = 0;
  for (const tier of tiers) if (accumulatedDeposit >= tier) level += 1;
  return level;
}

/** Sub-commission rate for a member's daily claim, or 0 when not eligible. */
export function agencySharePercent(
  ownerRole: AgencyShareRole,
  sourceRole: AgencyShareSourceRole,
  accumulatedDeposit: number
): number {
  if (agencyTierLevel(ownerRole, accumulatedDeposit) === 0) return 0;
  if (ownerRole === 'SP') {
    return sourceRole === 'AGENT' ? SP_AGENT_SHARE_PERCENT : SP_HOST_SHARE_PERCENT;
  }
  return sourceRole === 'HOST' ? AGENT_HOST_SHARE_PERCENT : 0;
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
  return role === 'SP'
    ? AGENCY_SHARE_SP_DEPOSIT
    : AGENCY_SHARE_AGENT_DEPOSIT;
}

// ---------------------------------------------------------------------------
// Commission Reward (SP / Agent, 30-day term)
//
// One active Commission Reward per agency at a time. It starts only when the
// accumulated deposit reaches the role's first tier and pays daily shares
// (SP: 5% of its Agents' commission + 10% of its Hosts' broad reward claims;
// Agent: 10% of its Hosts' claims) for 30 days. At the end of the term the
// accumulated deposit earns 10% extra Diamonds automatically.
// ---------------------------------------------------------------------------

export function commissionRewardEligible(
  role: AgencyShareRole,
  accumulatedDeposit: number
): boolean {
  return agencyTierLevel(role, accumulatedDeposit) > 0;
}

export function commissionRewardTermEndMs(startMs: number): number {
  return startMs + AGENCY_DEPOSIT_TERM_DAYS * DEPOSIT_DAY_MS;
}

export function commissionRewardActive(
  startMs: number,
  nowMs: number
): boolean {
  return startMs > 0 && nowMs < commissionRewardTermEndMs(startMs);
}

/** True when the agency may open a new Commission Reward. */
export function canTakeCommissionReward(input: {
  role: AgencyShareRole;
  accumulatedDeposit: number;
  activeCommissionStartMs: number;
  nowMs: number;
}): boolean {
  if (!commissionRewardEligible(input.role, input.accumulatedDeposit)) return false;
  return !commissionRewardActive(input.activeCommissionStartMs, input.nowMs);
}

/** 10% of the accumulated deposit, paid to the Diamond balance at term end. */
export function commissionRewardMaturityDiamonds(accumulatedDeposit: number): number {
  return computeDepositReward(accumulatedDeposit);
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

// ===========================================================================
// Multi-Guest Broad Reward (15-day pack)
//
// One pack at a time. Tier is set by the accumulated deposit:
//   2,00,000 -> 300 gifts/day -> 3,000 Diamonds/day
//   5,00,000 -> 600 gifts/day -> 7,000 Diamonds/day
//   10,00,000 -> 1,000 gifts/day -> 15,000 Diamonds/day
// Each day also needs 3 hours on a multi-guest board, counted only from
// sessions of at least 5 minutes. At the end of the 15-day term the deposit
// matures and 10% extra Diamonds are credited.
// ===========================================================================
export const MULTI_GUEST_TERM_DAYS = 15;
export const MULTI_GUEST_MIN_SESSION_MINUTES = 5;
export const MULTI_GUEST_DAILY_BOARD_MINUTES = 180;

/** Tier for the accumulated deposit, or null below the first tier. */
export function multiGuestTier(accumulatedDeposit: number) {
  return depositRewardTier(accumulatedDeposit);
}

/** Counts board sessions that lasted at least `minMinutes`. */
export function countQualifiedSessions(
  sessionMinutes: number[],
  minMinutes: number = MULTI_GUEST_MIN_SESSION_MINUTES
): number {
  return sessionMinutes.filter((m) => Number.isFinite(m) && m >= minMinutes).length;
}

export interface MultiGuestDailyInput {
  accumulatedDeposit: number;
  boardMinutes: number;
  giftDiamondsReceived: number;
  qualifiedSessions: number;
  alreadyClaimedToday?: boolean;
}

export interface MultiGuestDailyResult {
  tier: (typeof DEPOSIT_REWARD_TIERS)[number] | null;
  eligible: boolean;
  claimDiamonds: number;
  missing: string[];
}

/** Daily claim check for the Multi-Guest Broad Reward. */
export function multiGuestDailyEligibility(input: MultiGuestDailyInput): MultiGuestDailyResult {
  const tier = multiGuestTier(input.accumulatedDeposit);
  const missing: string[] = [];
  if (!tier) {
    return { tier: null, eligible: false, claimDiamonds: 0, missing: ['deposit tier'] };
  }
  if (input.qualifiedSessions < 1) missing.push(`${MULTI_GUEST_MIN_SESSION_MINUTES}-min session`);
  if (input.boardMinutes < MULTI_GUEST_DAILY_BOARD_MINUTES) {
    missing.push(`${MULTI_GUEST_DAILY_BOARD_MINUTES} board minutes`);
  }
  if (input.giftDiamondsReceived < tier.minGiftDiamonds) {
    missing.push(`${tier.minGiftDiamonds} gifts`);
  }
  if (input.alreadyClaimedToday) missing.push('already claimed today');
  const eligible = missing.length === 0;
  return {
    tier,
    eligible,
    claimDiamonds: eligible ? tier.claimDiamonds : 0,
    missing,
  };
}

/** Deposit plus 10% extra, credited to Diamonds at maturity. */
export function multiGuestMaturityDiamonds(principal: number): number {
  if (!Number.isFinite(principal) || principal <= 0) return 0;
  return Math.floor(principal) + computeDepositReward(principal);
}

/** Whole days left in the 15-day term (0 when expired). */
export function multiGuestRemainingDays(termEndsAtMs: number, nowMs: number): number {
  if (!Number.isFinite(termEndsAtMs) || termEndsAtMs <= nowMs) return 0;
  return Math.ceil((termEndsAtMs - nowMs) / DEPOSIT_DAY_MS);
}

/** True while a pack is running (one pack at a time). */
export function multiGuestPackLocked(termEndsAtMs: number, nowMs: number): boolean {
  return Number.isFinite(termEndsAtMs) && termEndsAtMs > nowMs;
}
