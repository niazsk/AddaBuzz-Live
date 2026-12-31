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
  createFoodFeastRoundId,
  drawCommitHash,
  guardedFoods,
  nextFoodFeastRoundNumber,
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
  /** Published before bets open; proven by revealSalt + rollUnit after draw. */
  commitHash: string | null;
  /** Private pre-committed draw values (never sent to clients before reveal). */
  pendingRollUnit: number | null;
  pendingSalt: string | null;
  revealSalt: string | null;
  history: FoodFeastHistoryEntry[];
  topWinners: FoodFeastTopWinner[];
  bets: FoodFeastBet[];
  settlements: FoodFeastSettlement[];
}

const MAX_HISTORY = 12;
const MAX_TOP_WINNERS = 5;

export function createInitialState(nowMs: number, epoch?: string | number): FoodFeastState {
  return {
    roundId: epoch !== undefined ? createFoodFeastRoundId(epoch, 1) : 'FF-1',
    phase: 'BETTING',
    startedAt: nowMs,
    endsAt: nowMs + PHASE_MS.BETTING,
    poolCoins: 0,
    jackpotProgress: 0,
    drawnFoodId: null,
    rollUnit: null,
    commitHash: null,
    pendingRollUnit: null,
    pendingSalt: null,
    revealSalt: null,
    history: [],
    topWinners: [],
    bets: [],
    settlements: [],
  };
}

/** Publish a pre-committed draw before betting opens for the round. */
export function prepareRoundCommit(
  state: FoodFeastState,
  rollUnit: number,
  salt: string
): FoodFeastState {
  return {
    ...state,
    commitHash: drawCommitHash(state.roundId, rollUnit, salt),
    pendingRollUnit: rollUnit,
    pendingSalt: salt,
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

/** Advances the round clock. `rollUnit`/`revealSalt` are injected by the server RNG. */
export function tickRound(
  state: FoodFeastState,
  nowMs: number,
  rollUnit?: number,
  revealSalt?: string
): FoodFeastState {
  if (nowMs < state.endsAt) return state;

  if (state.phase === 'BETTING') {
    // Prefer the pre-committed roll; fall back to the injected value only when
    // no commit was prepared (legacy/tests).
    const roll =
      state.pendingRollUnit !== null
        ? state.pendingRollUnit
        : typeof rollUnit === 'number'
          ? rollUnit
          : 0;
    const salt = state.pendingSalt ?? revealSalt ?? '';
    const drawn = pickFood(roll, guardedFoods(state.poolCoins));
    return {
      ...state,
      phase: 'DRAWING',
      startedAt: nowMs,
      endsAt: nowMs + PHASE_MS.DRAWING,
      drawnFoodId: drawn.id,
      rollUnit: roll,
      revealSalt: salt,
      pendingRollUnit: null,
      pendingSalt: null,
    };
  }

  if (state.phase === 'DRAWING') {
    const settlements: FoodFeastSettlement[] = [];
    // Jar conservation: at most ONE eligible bet receives the full jar per
    // round (the first highest-stake eligible bet), so multiple winners can
    // never each drain the full jackpot.
    const eligibleJackpotIndexes = state.bets
      .map((bet, index) => ({ bet, index }))
      .filter(
        ({ bet }) =>
          qualifiesForJackpot(bet.stake, bet.foodId, state.drawnFoodId ?? '') &&
          state.jackpotProgress >= JACKPOT_TARGET
      )
      .sort((a, b) => b.bet.stake - a.bet.stake || a.index - b.index);
    const jackpotWinnerIndex = eligibleJackpotIndexes[0]?.index ?? -1;
    const jackpotPaid = jackpotWinnerIndex >= 0 ? state.jackpotProgress : 0;
    for (const [index, bet] of state.bets.entries()) {
      const payout = betPayout(bet.stake, bet.foodId, state.drawnFoodId ?? '', state.poolCoins);
      const jackpot = index === jackpotWinnerIndex ? jackpotPaid : 0;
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
  // Round IDs include the server epoch so restarts never collide with old keys.
  const epochMatch = state.roundId.match(/^FF-([^-]+)-\d+$/);
  const epoch = epochMatch ? epochMatch[1] : undefined;
  const grownJackpot = Math.min(
    JACKPOT_TARGET,
    state.jackpotProgress + Math.floor(state.poolCoins * 0.01)
  );
  return {
    ...createInitialState(nowMs, epoch),
    roundId: epoch
      ? createFoodFeastRoundId(epoch, nextFoodFeastRoundNumber(state.roundId))
      : `FF-${nextFoodFeastRoundNumber(state.roundId)}`,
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
    // Never leak the roll or salt before the draw is revealed.
    rollUnit: state.phase === 'BETTING' ? null : state.rollUnit,
    revealSalt: state.phase === 'BETTING' ? null : state.revealSalt,
    commitHash: state.commitHash,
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
