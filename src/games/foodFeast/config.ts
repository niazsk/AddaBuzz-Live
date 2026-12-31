/**
 * Food Feast Arena - shared rules for the Render game engine and the app UI.
 *
 * Server-authoritative: the engine on Render owns the round ticker, the draw
 * and the settlement snapshot; the client only renders state and sends bets.
 *
 * Economy: the player bets Coins on one food. If the drawn food is theirs,
 * the payout is `stake x multiplier`. Weights are chosen so every food has the
 * same expected return (TARGET_RTP), which keeps the game fair and stops a
 * "always bet the best food" coin-printing exploit.
 */

export type FoodFeastPhase = 'BETTING' | 'DRAWING' | 'RESULT';

export interface FoodFeastFood {
  id: string;
  label: string;
  emoji: string;
  multiplier: number;
  weight: number;
  accentHex: string;
}

/** Base expected return ~89.46% for every food (weights = RTP / multiplier). */
export const TARGET_RTP = 89;

const RAW_FOODS: Array<Omit<FoodFeastFood, 'weight'>> = [
  // 4.5X (not 5X) keeps every food at the same expected return: with 8 foods
  // and fair weights, RTP = 1 / SUM(1/multiplier) = 89.46%.
  { id: 'tomato', label: 'Tomato', emoji: '🍅', multiplier: 4.5, accentHex: '#F87171' },
  { id: 'turnip', label: 'Turnip', emoji: '🥬', multiplier: 4.5, accentHex: '#FB923C' },
  { id: 'mushroom', label: 'Mushroom', emoji: '🍄', multiplier: 4.5, accentHex: '#E879F9' },
  { id: 'maize', label: 'Maize', emoji: '🌽', multiplier: 4.5, accentHex: '#FACC15' },
  { id: 'sausage', label: 'Sausage', emoji: '🌭', multiplier: 10, accentHex: '#FDBA74' },
  { id: 'drumstick', label: 'Drumstick', emoji: '🍗', multiplier: 15, accentHex: '#F59E0B' },
  { id: 'shrimp', label: 'Shrimp', emoji: '🦐', multiplier: 25, accentHex: '#FB7185' },
  { id: 'meat', label: 'Meat', emoji: '🥩', multiplier: 45, accentHex: '#EF4444' },
];

function normalizedWeights(): number[] {
  const raw = RAW_FOODS.map((f) => TARGET_RTP / f.multiplier);
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => Math.round((w / total) * 10000) / 100); // % with 2 decimals
}

const WEIGHTS = normalizedWeights();

/** The eight foods; the four 4.5X entries share ~79.5% of the draw. */
export const FOOD_FEAST_FOODS: FoodFeastFood[] = RAW_FOODS.map((f, i) => ({
  ...f,
  weight: WEIGHTS[i],
}));

export const FOOD_BY_ID = new Map(FOOD_FEAST_FOODS.map((f) => [f.id, f]));

/** Mobile bet chips, cheapest first. */
export const FOOD_FEAST_CHIPS = [1000, 5000, 10000, 50000] as const;
const FOOD_FEAST_CHIP_SET = new Set<number>(FOOD_FEAST_CHIPS);

/** Server-authoritative stake allowlist: no arbitrary client amounts. */
export function isValidFoodFeastStake(stake: unknown): stake is number {
  return (
    typeof stake === 'number' &&
    Number.isSafeInteger(stake) &&
    FOOD_FEAST_CHIP_SET.has(stake)
  );
}

/** Collision-free round IDs across server restarts (epoch + sequence). */
export function createFoodFeastRoundId(epoch: string | number, seq: number): string {
  return `FF-${epoch}-${seq}`;
}

export function nextFoodFeastRoundNumber(roundId: string): number {
  const tail = roundId.slice(roundId.lastIndexOf('-') + 1);
  const n = Number(tail);
  return Number.isSafeInteger(n) && n > 0 ? n + 1 : 1;
}

/** Isomorphic commit-reveal hash (FNV-1a 32-bit hex, no crypto dependency). */
export function drawCommitHash(
  roundId: string,
  rollUnit: number,
  salt: string
): string {
  const input = `${roundId}:${salt}:${rollUnit.toFixed(9)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Jackpot jar: fills by 1% of every stake, paid at 45X only to big bets. */
export const JACKPOT_TARGET = 1000;
export const JACKPOT_MIN_BET = 5000;

export const PHASE_MS: Record<FoodFeastPhase, number> = {
  BETTING: 15000,
  DRAWING: 5000,
  RESULT: 5000,
};

/**
 * Pool guard: a round may never pay out more than this share of the visible
 * pool. When the pool is low, the rare high multipliers are dampened.
 */
export const POOL_PAYOUT_CAP_RATIO = 0.6;
export const POOL_LOW_THRESHOLD = 20000;

/** Weighted pick from an explicit roll unit in [0, 1) (deterministic tests). */
export function pickFood(
  rollUnit: number,
  foods: FoodFeastFood[] = FOOD_FEAST_FOODS
): FoodFeastFood {
  const total = foods.reduce((sum, f) => sum + f.weight, 0);
  const unit = Math.min(Math.max(Number.isFinite(rollUnit) ? rollUnit : 0, 0), 0.999999999);
  let point = unit * total;
  for (const food of foods) {
    point -= food.weight;
    if (point < 0) return food;
  }
  return foods[foods.length - 1];
}

/**
 * Applies the pool guard: when the round pool is thin, the 25X/45X weights
 * are dampened so a single round cannot drain the table.
 */
export function guardedFoods(poolCoins: number): FoodFeastFood[] {
  if (poolCoins >= POOL_LOW_THRESHOLD) return FOOD_FEAST_FOODS;
  const damp = Math.max(0.15, poolCoins / POOL_LOW_THRESHOLD);
  return FOOD_FEAST_FOODS.map((f) =>
    f.multiplier >= 25 ? { ...f, weight: Math.round(f.weight * damp * 100) / 100 } : f
  );
}

/**
 * Max payout a single round may settle for, given the pool. The cap never
 * drops below the player's own stake, so a winning bet can never lose principal.
 */
export function roundPayoutCap(poolCoins: number, stake = 0): number {
  return Math.max(
    0,
    Math.floor(stake),
    Math.floor(poolCoins * POOL_PAYOUT_CAP_RATIO)
  );
}

/** Payout for one winning bet (0 when the food did not hit). */
export function betPayout(
  stake: number,
  betFoodId: string,
  drawnFoodId: string,
  poolCoins: number
): number {
  if (betFoodId !== drawnFoodId) return 0;
  const food = FOOD_BY_ID.get(betFoodId);
  if (!food) return 0;
  const safeStake = Math.max(0, Math.floor(stake));
  const gross = safeStake * food.multiplier;
  return Math.max(safeStake, Math.min(gross, roundPayoutCap(poolCoins, safeStake)));
}

/** Jackpot eligibility: rare meat hit with a big enough stake. */
export function qualifiesForJackpot(
  stake: number,
  betFoodId: string,
  drawnFoodId: string
): boolean {
  return betFoodId === drawnFoodId && betFoodId === 'meat' && stake >= JACKPOT_MIN_BET;
}

/** Wallet idempotency keys (debited once per item, paid once per round). */
export function betLockKey(roundId: string, uid: string, foodId: string): string {
  return `gameRound_${roundId}_${uid}_${foodId}`;
}
export function payoutKey(roundId: string, uid: string): string {
  return `gameRound_${roundId}_${uid}_win`;
}
