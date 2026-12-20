import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agencySharePercent,
  agencyTierLevel,
  agencyShareThreshold,
  agencyShareWindowEndMs,
  AGENCY_SHARE_AGENT_DEPOSIT,
  AGENCY_SHARE_SP_DEPOSIT,
  AGENCY_SHARE_VALIDITY_DAYS,
  canTakeCommissionReward,
  commissionRewardActive,
  commissionRewardEligible,
  commissionRewardMaturityDiamonds,
  commissionRewardTermEndMs,
  computeDepositReward,
  depositRewardTier,
  depositStatus,
  depositTierClaim,
  DEPOSIT_DAY_MS,
  DEPOSIT_MAX_AMOUNT,
  DEPOSIT_MIN_AMOUNT,
  DEPOSIT_REWARD_PERCENT,
  isRewardClaimable,
  validateDepositAmount,
  WALLET_POLICY,
  MULTI_GUEST_TERM_DAYS,
  MULTI_GUEST_MIN_SESSION_MINUTES,
  MULTI_GUEST_DAILY_BOARD_MINUTES,
  multiGuestTier,
  countQualifiedSessions,
  multiGuestDailyEligibility,
  multiGuestMaturityDiamonds,
  multiGuestRemainingDays,
  multiGuestPackLocked,
} from './depositPolicy';

test('WALLET_POLICY enforces no top-up and no real-money payments', () => {
  assert.deepEqual(WALLET_POLICY.currencies, ['COIN', 'DIAMOND']);
  assert.equal(WALLET_POLICY.noTopUp, true);
  assert.equal(WALLET_POLICY.noRealMoneyPayments, true);
  assert.equal(WALLET_POLICY.maxGuestSeats, 8);
});

test('validateDepositAmount enforces min, max, balance, and integer floor', () => {
  const belowMin = validateDepositAmount(DEPOSIT_MIN_AMOUNT - 1, 50_000);
  assert.equal(belowMin.ok, false);
  if (!belowMin.ok) assert.equal(belowMin.title, 'Minimum Amount');

  const nanInput = validateDepositAmount(Number.NaN, 50_000);
  assert.equal(nanInput.ok, false);

  const insufficient = validateDepositAmount(20_000, 10_000);
  assert.equal(insufficient.ok, false);
  if (!insufficient.ok) assert.equal(insufficient.title, 'Insufficient Balance');

  const aboveMax = validateDepositAmount(DEPOSIT_MAX_AMOUNT + 1, DEPOSIT_MAX_AMOUNT + 10_000);
  assert.equal(aboveMax.ok, false);
  if (!aboveMax.ok) assert.equal(aboveMax.title, 'Maximum Amount');

  const valid = validateDepositAmount(10_500.9, 50_000);
  assert.deepEqual(valid, { ok: true, amount: 10_500 });
});

test('deposit reward credits 10% of the deposit', () => {
  assert.equal(DEPOSIT_REWARD_PERCENT, 10);
  assert.equal(computeDepositReward(200000), 20000);
  assert.equal(computeDepositReward(1_005), 100);
  assert.equal(computeDepositReward(1000), 100);
  assert.equal(computeDepositReward(0), 0);
  assert.equal(computeDepositReward(-100), 0);
});

test('depositStatus and isRewardClaimable cover full lifecycle', () => {
  const maturesAt = 1_000_000;
  const rewardWindowEndsAt = maturesAt + 15 * DEPOSIT_DAY_MS;

  const locked = {
    principalWithdrawn: false,
    rewardCredited: false,
    maturesAt,
    rewardWindowEndsAt,
  };
  assert.equal(depositStatus(locked, maturesAt - 1), 'LOCKED');
  assert.equal(isRewardClaimable(locked, maturesAt - 1), false);

  assert.equal(depositStatus(locked, maturesAt), 'REWARD PENDING');
  assert.equal(isRewardClaimable(locked, maturesAt), true);
  assert.equal(isRewardClaimable(locked, rewardWindowEndsAt), true);

  assert.equal(depositStatus(locked, rewardWindowEndsAt + 1), 'REWARD EXPIRED');
  assert.equal(isRewardClaimable(locked, rewardWindowEndsAt + 1), false);

  const credited = { ...locked, rewardCredited: true };
  assert.equal(depositStatus(credited, maturesAt), 'MATURED');
  assert.equal(isRewardClaimable(credited, maturesAt), false);

  const closed = { ...locked, principalWithdrawn: true };
  assert.equal(depositStatus(closed, maturesAt), 'CLOSED');
  assert.equal(isRewardClaimable(closed, maturesAt), false);
});

test('deposit tiers pick the highest reached tier', () => {
  assert.equal(depositRewardTier(199999), null);
  assert.equal(depositRewardTier(200000)?.claimDiamonds, 3000);
  assert.equal(depositRewardTier(600000)?.claimDiamonds, 7000);
  assert.equal(depositRewardTier(1000000)?.claimDiamonds, 15000);
});

test('tier claim requires gifts and activity conditions', () => {
  const base = {
    accumulatedDeposit: 500000,
    giftDiamondsReceived: 600,
    boardMinutes: 180,
    activeMsLast24h: 3 * 60 * 60 * 1000,
  };
  assert.equal(depositTierClaim(base), 7000);
  assert.equal(depositTierClaim({ ...base, giftDiamondsReceived: 599 }), 0);
  assert.equal(depositTierClaim({ ...base, boardMinutes: 179 }), 0);
  assert.equal(depositTierClaim({ ...base, activeMsLast24h: 2 * 60 * 60 * 1000 }), 0);
  assert.equal(depositTierClaim({ ...base, accumulatedDeposit: 199999 }), 0);
});

test('agency share thresholds and 30-day window', () => {
  assert.equal(AGENCY_SHARE_SP_DEPOSIT, 800_000);
  assert.equal(AGENCY_SHARE_AGENT_DEPOSIT, 600_000);
  assert.equal(agencyShareThreshold('SP'), 800_000);
  assert.equal(agencyShareThreshold('AGENT'), 600_000);

  const start = 1_700_000_000_000;
  assert.equal(AGENCY_SHARE_VALIDITY_DAYS, 30);
  assert.equal(
    agencyShareWindowEndMs(start),
    start + AGENCY_SHARE_VALIDITY_DAYS * DEPOSIT_DAY_MS
  );
});

test('agency tiers count the accumulated deposit', () => {
  assert.equal(agencyTierLevel('SP', 799999), 0);
  assert.equal(agencyTierLevel('SP', 800000), 1);
  assert.equal(agencyTierLevel('SP', 12800000), 5);
  assert.equal(agencyTierLevel('AGENT', 599999), 0);
  assert.equal(agencyTierLevel('AGENT', 600000), 1);
  assert.equal(agencyTierLevel('AGENT', 9600000), 5);
});

test('SP earns 5% from agents and 10% from hosts', () => {
  assert.equal(agencySharePercent('SP', 'AGENT', 800000), 5);
  assert.equal(agencySharePercent('SP', 'HOST', 800000), 10);
  assert.equal(agencySharePercent('SP', 'AGENT', 799999), 0);
});

test('Agent earns 10% from hosts only, when tier-qualified', () => {
  assert.equal(agencySharePercent('AGENT', 'HOST', 600000), 10);
  assert.equal(agencySharePercent('AGENT', 'AGENT', 600000), 0);
  assert.equal(agencySharePercent('AGENT', 'HOST', 599999), 0);
});

test('Commission Reward: one active reward per agency, 30-day term', () => {
  const day = 24 * 60 * 60 * 1000;
  const start = 1_700_000_000_000;
  assert.equal(commissionRewardEligible('SP', 800000), true);
  assert.equal(commissionRewardEligible('SP', 799999), false);
  assert.equal(commissionRewardEligible('AGENT', 600000), true);
  assert.equal(commissionRewardTermEndMs(start), start + 30 * day);
  assert.equal(commissionRewardActive(start, start + 29 * day), true);
  assert.equal(commissionRewardActive(start, start + 30 * day), false);
  // a second reward is blocked while the first term is running
  assert.equal(
    canTakeCommissionReward({ role: 'SP', accumulatedDeposit: 800000, activeCommissionStartMs: start, nowMs: start + day }),
    false
  );
  assert.equal(
    canTakeCommissionReward({ role: 'SP', accumulatedDeposit: 800000, activeCommissionStartMs: start, nowMs: start + 30 * day }),
    true
  );
  // not eligible below the first tier
  assert.equal(
    canTakeCommissionReward({ role: 'AGENT', accumulatedDeposit: 599999, activeCommissionStartMs: 0, nowMs: start }),
    false
  );
});

test('Commission Reward maturity pays 10% of the accumulated deposit', () => {
  assert.equal(commissionRewardMaturityDiamonds(800000), 80000);
  assert.equal(commissionRewardMaturityDiamonds(12800000), 1280000);
  assert.equal(commissionRewardMaturityDiamonds(0), 0);
});

test('Multi-Guest Broad Reward: 15-day pack and 10% maturity', () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(MULTI_GUEST_TERM_DAYS, 15);
  const start = 1_700_000_000_000;
  const end = start + MULTI_GUEST_TERM_DAYS * day;
  assert.equal(multiGuestPackLocked(end, start + day), true);
  assert.equal(multiGuestPackLocked(end, end), false);
  assert.equal(multiGuestRemainingDays(end, start), 15);
  assert.equal(multiGuestRemainingDays(end, start + 10 * day), 5);
  assert.equal(multiGuestRemainingDays(end, end + 1), 0);
  // deposit + 10% extra, credited as Diamonds
  assert.equal(multiGuestMaturityDiamonds(200000), 220000);
  assert.equal(multiGuestMaturityDiamonds(1000), 1100);
  assert.equal(multiGuestMaturityDiamonds(0), 0);
});

test('Multi-Guest Broad Reward: tiers and daily claim conditions', () => {
  assert.equal(MULTI_GUEST_MIN_SESSION_MINUTES, 5);
  assert.equal(MULTI_GUEST_DAILY_BOARD_MINUTES, 180);
  assert.equal(multiGuestTier(199999), null);
  assert.equal(multiGuestTier(200000)?.claimDiamonds, 3000);
  assert.equal(multiGuestTier(500000)?.claimDiamonds, 7000);
  assert.equal(multiGuestTier(1000000)?.claimDiamonds, 15000);

  assert.equal(countQualifiedSessions([4, 5, 10]), 2);
  assert.equal(countQualifiedSessions([1, 2, 4]), 0);

  const ok = multiGuestDailyEligibility({
    accumulatedDeposit: 500000,
    boardMinutes: 180,
    giftDiamondsReceived: 600,
    qualifiedSessions: 1,
  });
  assert.equal(ok.eligible, true);
  assert.equal(ok.claimDiamonds, 7000);

  const shortBoard = multiGuestDailyEligibility({
    accumulatedDeposit: 500000,
    boardMinutes: 179,
    giftDiamondsReceived: 600,
    qualifiedSessions: 1,
  });
  assert.equal(shortBoard.eligible, false);

  const noSession = multiGuestDailyEligibility({
    accumulatedDeposit: 500000,
    boardMinutes: 180,
    giftDiamondsReceived: 600,
    qualifiedSessions: 0,
  });
  assert.equal(noSession.eligible, false);

  const fewGifts = multiGuestDailyEligibility({
    accumulatedDeposit: 1000000,
    boardMinutes: 180,
    giftDiamondsReceived: 999,
    qualifiedSessions: 1,
  });
  assert.equal(fewGifts.eligible, false);

  const claimed = multiGuestDailyEligibility({
    accumulatedDeposit: 500000,
    boardMinutes: 180,
    giftDiamondsReceived: 600,
    qualifiedSessions: 1,
    alreadyClaimedToday: true,
  });
  assert.equal(claimed.eligible, false);
  assert.equal(claimed.claimDiamonds, 0);
});
