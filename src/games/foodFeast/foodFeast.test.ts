import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOD_FEAST_FOODS,
  FOOD_BY_ID,
  JACKPOT_TARGET,
  PHASE_MS,
  TARGET_RTP,
  betPayout,
  drawCommitHash,
  guardedFoods,
  isValidFoodFeastStake,
  pickFood,
  qualifiesForJackpot,
  roundPayoutCap,
  betLockKey,
  payoutKey,
} from './config';
import {
  createInitialState,
  placeBet,
  prepareRoundCommit,
  publicState,
  tickRound,
} from './engine';

test('weights sum to 100 and every food returns the target RTP', () => {
  const total = FOOD_FEAST_FOODS.reduce((sum, f) => sum + f.weight, 0);
  assert.ok(Math.abs(total - 100) < 0.2, `weights sum ${total}`);
  for (const food of FOOD_FEAST_FOODS) {
    const rtp = food.weight * food.multiplier; // percent: weight% x multiplier
    assert.ok(Math.abs(rtp - TARGET_RTP) < 1.5, `${food.id} RTP ${rtp}`);
  }
});

test('pickFood is deterministic and covers the weighted range', () => {
  assert.equal(pickFood(0).id, FOOD_FEAST_FOODS[0].id);
  assert.equal(pickFood(0.999999).id, FOOD_FEAST_FOODS[FOOD_FEAST_FOODS.length - 1].id);
  // Mid-range roll lands past the four 5X foods.
  assert.notEqual(pickFood(0.8).id, 'tomato');
  assert.equal(pickFood(0.5).id, pickFood(0.5).id);
});

test('pool guard dampens the rare foods when the pool is low', () => {
  const healthy = guardedFoods(50000).find((f) => f.id === 'meat')!;
  const thin = guardedFoods(2000).find((f) => f.id === 'meat')!;
  assert.ok(thin.weight < healthy.weight);
  assert.equal(roundPayoutCap(10000), 6000);
});

test('betPayout pays only the drawn food and respects the pool cap', () => {
  assert.equal(betPayout(1000, 'tomato', 'meat', 100000), 0);
  const stake = 1000;
  const tomato = FOOD_BY_ID.get('tomato')!;
  assert.equal(betPayout(stake, 'tomato', 'tomato', 10_000_000), stake * tomato.multiplier);
  // Pool guard never pays less than the player's own stake on a win.
  assert.equal(betPayout(100000, 'meat', 'meat', 1000), 100000);
});

test('jackpot needs the meat hit and a big enough stake', () => {
  assert.equal(qualifiesForJackpot(5000, 'meat', 'meat'), true);
  assert.equal(qualifiesForJackpot(4999, 'meat', 'meat'), false);
  assert.equal(qualifiesForJackpot(5000, 'shrimp', 'shrimp'), false);
});

test('round engine: phases advance and settlements are computed once', () => {
  const t0 = 1_000_000;
  let state = createInitialState(t0);
  assert.equal(state.phase, 'BETTING');

  const bet = { uid: 'u1', foodId: 'tomato', stake: 1000, betKey: betLockKey(state.roundId, 'u1', 'tomato') };
  const placed = placeBet(state, bet);
  assert.ok(placed.ok);
  state = placed.state;

  // Idempotent: same key again is a no-op.
  const again = placeBet(state, bet);
  assert.ok(again.ok);
  assert.equal(again.state.bets.length, 1);

  // Multi-item: the same user may bet every other food too.
  const second = placeBet(state, {
    ...bet,
    foodId: 'meat',
    betKey: betLockKey(state.roundId, 'u1', 'meat'),
  });
  assert.ok(second.ok);
  state = second.state;

  // One bet per food per user.
  const dup = placeBet(state, { ...bet, betKey: 'other', foodId: 'tomato' });
  assert.equal(dup.ok, false);

  // Another user joins the tomato side.
  const u2 = placeBet(state, {
    ...bet,
    uid: 'u2',
    betKey: betLockKey(state.roundId, 'u2', 'tomato'),
  });
  assert.ok(u2.ok);
  state = u2.state;

  // BETTING -> DRAWING (roll 0 draws the first food).
  state = tickRound(state, t0 + PHASE_MS.BETTING + 1, 0);
  assert.equal(state.phase, 'DRAWING');
  assert.equal(state.drawnFoodId, FOOD_FEAST_FOODS[0].id);

  // DRAWING -> RESULT settles the winners (both users bet tomato).
  state = tickRound(state, state.endsAt + 1);
  assert.equal(state.phase, 'RESULT');
  assert.equal(state.settlements.length, 2);
  const mine = state.settlements.find((s) => s.uid === 'u1')!;
  // The round cap is 60% of the pool (three 1,000 stakes = 3,000 -> 1,800).
  assert.equal(mine.payout, Math.min(1000 * FOOD_BY_ID.get('tomato')!.multiplier, roundPayoutCap(3000)));
  assert.ok(state.jackpotProgress >= 0);

  // RESULT -> next round keeps history and clears bets.
  state = tickRound(state, state.endsAt + 1);
  assert.equal(state.phase, 'BETTING');
  assert.equal(state.roundId, 'FF-2');
  assert.equal(state.bets.length, 0);
  assert.equal(state.history.length, 1);
  assert.ok(state.jackpotProgress > 0);
});

test('public state hides other players and exposes my settlement', () => {
  const t0 = 5_000;
  let state = createInitialState(t0);
  state = tickRound(state, t0 + PHASE_MS.BETTING + 1, 0.99);
  state = tickRound(state, state.endsAt + 1);
  const view = publicState(state, 'u1');
  assert.equal(view.players, 0);
  assert.deepEqual(view.myBets, []);
  assert.deepEqual(view.mySettlements, []);
  assert.equal(view.drawnFoodId, state.drawnFoodId);
  assert.equal(typeof payoutKey('FF-1', 'u1'), 'string');
  assert.match(payoutKey('FF-1', 'u1'), /^gameRound_FF-1_u1_win$/);
  assert.equal(betLockKey('FF-1', 'u1', 'tomato'), 'gameRound_FF-1_u1_tomato');
});

test('stake allowlist rejects tampered amounts', () => {
  assert.equal(isValidFoodFeastStake(1000), true);
  assert.equal(isValidFoodFeastStake(50000), true);
  assert.equal(isValidFoodFeastStake(999), false);
  assert.equal(isValidFoodFeastStake(1), false);
  assert.equal(isValidFoodFeastStake('1000'), false);
  assert.equal(isValidFoodFeastStake(NaN), false);
});

test('multi-winner jackpot conserves the jar (single eligible winner)', () => {
  const t0 = 9_000_000;
  let state = prepareRoundCommit(createInitialState(t0, 'epoch-j'), 0.999999, 'salt');
  state = { ...state, jackpotProgress: JACKPOT_TARGET };
  const b1 = placeBet(state, { uid: 'u1', foodId: 'meat', stake: 5000, betKey: betLockKey(state.roundId, 'u1', 'meat') });
  assert.ok(b1.ok);
  state = placeBet(b1.state, { uid: 'u2', foodId: 'meat', stake: 10000, betKey: betLockKey(b1.state.roundId, 'u2', 'meat') }).state;
  state = tickRound(state, state.endsAt + 1); // DRAWING (roll draws meat)
  assert.equal(state.drawnFoodId, 'meat');
  state = tickRound(state, state.endsAt + 1); // RESULT
  const jackpots = state.settlements.map((s) => s.jackpot);
  assert.equal(jackpots.filter((j) => j > 0).length, 1);
  assert.equal(jackpots.reduce((a, b) => a + b, 0), JACKPOT_TARGET);
  assert.equal(state.jackpotProgress, 0);
});

test('a winning bet never pays less than its own stake', () => {
  const stake = 1000;
  const cap = roundPayoutCap(1000, stake);
  assert.equal(cap, stake);
  assert.equal(betPayout(stake, 'tomato', 'tomato', 1000), stake);
  assert.equal(betPayout(50000, 'meat', 'meat', 50000), 50000);
});

test('restart round IDs never collide with old payout keys', () => {
  const a = createInitialState(1000, 'epoch-A');
  const b = createInitialState(2000, 'epoch-B');
  assert.notEqual(a.roundId, b.roundId);
  assert.notEqual(payoutKey(a.roundId, 'u1'), payoutKey(b.roundId, 'u1'));
  assert.match(a.roundId, /^FF-epoch-A-1$/);
});

test('commit-reveal stays hidden until draw and verifies on reveal', () => {
  const t0 = 2_000_000;
  let state = prepareRoundCommit(createInitialState(t0, 'epoch-c'), 0.42, 'salt-xyz');
  const hidden = publicState(state, 'u1');
  assert.equal(hidden.rollUnit, null);
  assert.equal(hidden.revealSalt, null);
  assert.equal(hidden.commitHash, drawCommitHash(state.roundId, 0.42, 'salt-xyz'));
  state = tickRound(state, state.endsAt + 1);
  const revealed = publicState(state, 'u1');
  assert.equal(revealed.rollUnit, 0.42);
  assert.equal(revealed.revealSalt, 'salt-xyz');
  assert.equal(drawCommitHash(state.roundId, revealed.rollUnit!, revealed.revealSalt!), revealed.commitHash);
});

test('duplicate betKey is idempotent across retries', () => {
  const t0 = 3_000_000;
  let state = createInitialState(t0, 'epoch-i');
  const bet = { uid: 'u1', foodId: 'tomato', stake: 1000, betKey: betLockKey(state.roundId, 'u1', 'tomato') };
  state = placeBet(state, bet).state;
  const again = placeBet(state, bet);
  assert.equal(again.ok, true);
  assert.equal(again.state.bets.length, 1);
  assert.equal(again.state.poolCoins, 1000);
});
