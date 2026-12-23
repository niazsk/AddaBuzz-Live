/**
 * Food Feast Arena round engine.
 *
 * Pure and deterministic: the Render server keeps the state in memory and
 * calls `tickRound` on a timer; tests replay exact timestamps and roll units.
 * Phases: BETTING -> DRAWING -> RESULT -> next round (BETTING).
 */
import {
  FOOD_BY_ID,
  FOOD_FEAST_FOODS,
  JACKPOT_TARGET,
  PHASE_MS,
  betPayout,
  guardedFoods,
  pickFood,
  qualifiesForJackpot,
} from './config';

export interface FoodFeastBet {
  uid: string;
  foodId: string;
  stake: number;
  betKey: string;
}

export interface FoodFeastSettlement {
  uid: string;
  foodId: string;
  stake: number;
  payout: number;
  jackpot: number;
}

export interface FoodFeastHistoryEntry {
  roundId: string;
  foodId: string;
  at: number;
}

export interface FoodFeastTopWinner {
  uid: string;
  payout: number;
  roundId: string;
}

export interface FoodFeastState {
  roundId: string;
  phase: 'BETTING' | 'DRAWING' | 'RESULT';
  endsAt: number;
  startedAt: number;
  poolCoins: number;
  jackpotProgress: number;
  drawnFoodId: string | null;
  rollUnit: number | null;
  history: FoodFeastHistoryEntry[];
  topWinners: FoodFeastTopWinner[];
  bets: FoodFeastBet[];
  settlements: FoodFeastSettlement[];
}

const MAX_HISTORY = 12;
const MAX_TOP_WINNERS = 5;

function nextRoundNumber(roundId: string): number {
  const n = Number(roundId.replace(/^FF-/, ''));
  return Number.isFinite(n) ? n + 1 : 1;
}

export function createInitialState(nowMs: number): FoodFeastState {
  return {
    roundId: 'FF-1',
    phase: 'BETTING',
    startedAt: nowMs,
    endsAt: nowMs + PHASE_MS.BETTING,
    poolCoins: 0,
    jackpotProgress: 0,
    drawnFoodId: null,
    rollUnit: null,
    history: [],
    topWinners: [],
    bets: [],
    settlements: [],
  };
}

export interface PlaceBetResult {
  ok: boolean;
  state: FoodFeastState;
  reason: string;
}

/** Places a bet for this round; duplicate keys are ignored (idempotent lock). */
export function placeBet(state: FoodFeastState, bet: FoodFeastBet): PlaceBetResult {
  if (state.phase !== 'BETTING') {
    return { ok: false, state, reason: 'Betting is closed for this round.' };
  }
  if (!FOOD_BY_ID.has(bet.foodId)) return { ok: false, state, reason: 'Unknown food.' };
  if (!Number.isFinite(bet.stake) || bet.stake <= 0) {
    return { ok: false, state, reason: 'Invalid stake.' };
  }
  if (state.bets.some((b) => b.betKey === bet.betKey)) {
    // Idempotent: the wallet was already debited for this key.
    return { ok: true, state, reason: '' };
  }
  if (state.bets.some((b) => b.uid === bet.uid && b.foodId === bet.foodId)) {
    return { ok: false, state, reason: 'You already bet on this food - pick another.' };
  }
  const next: FoodFeastState = {
    ...state,
    bets: [...state.bets, { ...bet, stake: Math.floor(bet.stake) }],
    poolCoins: state.poolCoins + Math.floor(bet.stake),
  };
  return { ok: true, state: next, reason: '' };
}

/** Advances the round clock. `rollUnit` is injected by the server RNG. */
export function tickRound(state: FoodFeastState, nowMs: number, rollUnit?: number): FoodFeastState {
  if (nowMs < state.endsAt) return state;

  if (state.phase === 'BETTING') {
    const roll = typeof rollUnit === 'number' ? rollUnit : 0;
    const drawn = pickFood(roll, guardedFoods(state.poolCoins));
    return {
      ...state,
      phase: 'DRAWING',
      startedAt: nowMs,
      endsAt: nowMs + PHASE_MS.DRAWING,
      drawnFoodId: drawn.id,
      rollUnit: roll,
    };
  }

  if (state.phase === 'DRAWING') {
    const settlements: FoodFeastSettlement[] = [];
    let jackpotPaid = 0;
    for (const bet of state.bets) {
      const payout = betPayout(bet.stake, bet.foodId, state.drawnFoodId ?? '', state.poolCoins);
      const jackpotEligible =
        qualifiesForJackpot(bet.stake, bet.foodId, state.drawnFoodId ?? '') &&
        state.jackpotProgress >= JACKPOT_TARGET;
      const jackpot = jackpotEligible ? state.jackpotProgress : 0;
      if (jackpot > 0) jackpotPaid = jackpot;
      if (payout > 0 || jackpot > 0) {
        settlements.push({
          uid: bet.uid,
          foodId: bet.foodId,
          stake: bet.stake,
          payout,
          jackpot,
        });
      }
    }
    const topWinners = [...state.topWinners];
    for (const s of settlements) {
      const total = s.payout + s.jackpot;
      if (total <= 0) continue;
      topWinners.unshift({ uid: s.uid, payout: total, roundId: state.roundId });
    }
    return {
      ...state,
      phase: 'RESULT',
      startedAt: nowMs,
      endsAt: nowMs + PHASE_MS.RESULT,
      settlements,
      jackpotProgress: jackpotPaid > 0 ? state.jackpotProgress - jackpotPaid : state.jackpotProgress,
      topWinners: topWinners.slice(0, MAX_TOP_WINNERS),
      history:
        state.drawnFoodId !== null
          ? [
              { roundId: state.roundId, foodId: state.drawnFoodId, at: nowMs },
              ...state.history,
            ].slice(0, MAX_HISTORY)
          : state.history,
    };
  }

  // RESULT -> next round. The jackpot jar grows by 1% of the finished pool.
  const grownJackpot = Math.min(
    JACKPOT_TARGET,
    state.jackpotProgress + Math.floor(state.poolCoins * 0.01)
  );
  return {
    ...createInitialState(nowMs),
    roundId: `FF-${nextRoundNumber(state.roundId)}`,
    jackpotProgress: grownJackpot,
    history: state.history,
    topWinners: state.topWinners,
  };
}

/** Public snapshot (bets of other users are never exposed). */
export function publicState(state: FoodFeastState, uid?: string) {
  const mine = uid ? state.bets.filter((b) => b.uid === uid) : [];
  const mySettlements = uid ? state.settlements.filter((s) => s.uid === uid) : [];
  return {
    roundId: state.roundId,
    phase: state.phase,
    endsAt: state.endsAt,
    poolCoins: state.poolCoins,
    jackpotProgress: state.jackpotProgress,
    jackpotTarget: JACKPOT_TARGET,
    drawnFoodId: state.phase === 'BETTING' ? null : state.drawnFoodId,
    rollUnit: state.phase === 'BETTING' ? null : state.rollUnit,
    history: state.history,
    topWinners: state.topWinners,
    players: state.bets.length,
    myBets: mine.map((b) => ({ foodId: b.foodId, stake: b.stake })),
    mySettlements: state.phase === 'RESULT' ? mySettlements : [],
    foods: FOOD_FEAST_FOODS.map((f) => ({
      id: f.id,
      label: f.label,
      emoji: f.emoji,
      multiplier: f.multiplier,
      weight: f.weight,
      accentHex: f.accentHex,
    })),
  };
}
