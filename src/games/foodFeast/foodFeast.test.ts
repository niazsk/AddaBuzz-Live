import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOD_FEAST_FOODS,
  FOOD_BY_ID,
  PHASE_MS,
  TARGET_RTP,
  betPayout,
  guardedFoods,
  pickFood,
  qualifiesForJackpot,
  roundPayoutCap,
  betLockKey,
  payoutKey,
} from './config';
import { createInitialState, placeBet, publicState, tickRound } from './engine';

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
  assert.equal(betPayout(100000, 'meat', 'meat', 1000), roundPayoutCap(1000));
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
