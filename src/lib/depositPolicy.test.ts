import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENCY_SHARE_AGENT_DEPOSIT,
  AGENCY_SHARE_PERCENT,
  AGENCY_SHARE_SUPER_AGENT_DEPOSIT,
  AGENCY_SHARE_VALIDITY_DAYS,
  agencyShareThreshold,
  agencyShareWindowEndMs,
  computeAgencyShareAmounts,
  computeDepositReward,
  DEPOSIT_BONUS_PERCENT,
  DEPOSIT_DAY_MS,
  DEPOSIT_MAX_AMOUNT,
  DEPOSIT_MIN_AMOUNT,
  depositStatus,
  isRewardClaimable,
  validateDepositAmount,
  WALLET_POLICY,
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

test('computeDepositReward calculates floored 10% diamond reward', () => {
  assert.equal(DEPOSIT_BONUS_PERCENT, 10);
  assert.equal(computeDepositReward(50_000), 5_000);
  assert.equal(computeDepositReward(1_005), 100);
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

test('agency share thresholds, 15-day window, and 10% share math', () => {
  assert.equal(AGENCY_SHARE_SUPER_AGENT_DEPOSIT, 800_000);
  assert.equal(AGENCY_SHARE_AGENT_DEPOSIT, 600_000);
  assert.equal(agencyShareThreshold('SUPER_AGENT'), 800_000);
  assert.equal(agencyShareThreshold('AGENT'), 600_000);

  const start = 1_700_000_000_000;
  assert.equal(
    agencyShareWindowEndMs(start),
    start + AGENCY_SHARE_VALIDITY_DAYS * DEPOSIT_DAY_MS
  );

  assert.equal(AGENCY_SHARE_PERCENT, 10);
  assert.deepEqual(computeAgencyShareAmounts(1_255, 899), {
    shareCoin: 125,
    shareDiamond: 89,
  });
  assert.deepEqual(computeAgencyShareAmounts(-50, Number.NaN), {
    shareCoin: 0,
    shareDiamond: 0,
  });
});
