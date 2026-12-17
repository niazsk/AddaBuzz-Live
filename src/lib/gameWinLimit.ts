/**
 * Hidden game-play limit: an ID that wins 50L (5,000,000) coins in any rolling
 * 24-hour window is locked out of all games until the window clears.
 */

export const GAME_WIN_LIMIT = 5_000_000;
export const GAME_WIN_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Prefixes of wallet ledger entries that represent a game win. */
export const GAME_WIN_KEY_PREFIXES = [
  'fm-w-',
  'gf-w-',
  'cf-',
  'bb-',
  'pl-',
  'cr-',
  'mn-',
  'hl-',
  'rl-',
] as const;

export function isGameWinKey(idempotencyKey: string): boolean {
  const key = String(idempotencyKey ?? '');
  return GAME_WIN_KEY_PREFIXES.some((prefix) => key.startsWith(prefix) && key.length > prefix.length);
}

export interface GameWinEntry {
  amount: number;
  createdAtMs: number;
}

/** Sums wins inside the rolling window ending at `nowMs`. */
export function sumRecentGameWins(entries: GameWinEntry[], nowMs: number): number {
  const windowStart = nowMs - GAME_WIN_WINDOW_MS;
  return entries.reduce((sum, entry) => {
    if (!Number.isFinite(entry.amount) || entry.amount <= 0) return sum;
    if (entry.createdAtMs < windowStart || entry.createdAtMs > nowMs) return sum;
    return sum + Math.floor(entry.amount);
  }, 0);
}

export interface GameWinLimitStatus {
  locked: boolean;
  wonInWindow: number;
  remaining: number;
  unlocksAtMs: number;
}

/**
 * Computes the lock state. `unlocksAtMs` is when the oldest win inside the
 * window falls out, so the player is unlocked automatically.
 */
export function gameWinLimitStatus(
  entries: GameWinEntry[],
  nowMs: number
): GameWinLimitStatus {
  const windowStart = nowMs - GAME_WIN_WINDOW_MS;
  const inWindow = entries
    .filter(
      (e) =>
        Number.isFinite(e.amount) &&
        e.amount > 0 &&
        e.createdAtMs >= windowStart &&
        e.createdAtMs <= nowMs
    )
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
  const wonInWindow = sumRecentGameWins(inWindow, nowMs);
  const locked = wonInWindow >= GAME_WIN_LIMIT;
  const unlocksAtMs = locked
    ? (inWindow[0]?.createdAtMs ?? nowMs) + GAME_WIN_WINDOW_MS
    : 0;
  return {
    locked,
    wonInWindow,
    remaining: Math.max(0, GAME_WIN_LIMIT - wonInWindow),
    unlocksAtMs,
  };
}
