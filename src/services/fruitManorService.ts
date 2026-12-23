import { auth } from '../lib/firebase';
import { liveApiUrl } from '../lib/apiBase';
import { assertGamePlayAllowed } from '../lib/gamePlayLock';

// ─────────────────────────────────────────────────────────────
// Fruit Manor transport: Express proxy → Supabase (service role).
// Board and bet slips live in Supabase; wallet debit/credit stays on
// Firebase and is performed by the browser via firestoreService helpers.
// ─────────────────────────────────────────────────────────────

export type SharedBoardPhase =
  | 'SCHEDULED'
  | 'OPEN'
  | 'LOCKED'
  | 'DRAWN'
  | 'SETTLING'
  | 'SETTLED'
  | 'VOIDED';

export interface SharedBoard {
  roundId: string;
  seq: number;
  configVersion: string;
  phase: SharedBoardPhase;
  phaseEndsAt: number;
  resultFruitId: string | null;
  recentResults: { roundId: string; seq: number; fruitId: string }[];
  leaderUid: string;
  leaderLeaseUntil: number;
}

export interface SharedBet {
  betId: string;
  roundId: string;
  uid: string;
  username: string;
  fruitId: string;
  stake: number;
  multiplier: number;
  status: 'PENDING' | 'ACCEPTED' | 'WON' | 'LOST' | 'REFUNDED' | 'VOIDED';
  payout: number;
  debitRef: string;
  creditRef?: string;
  createdAt: number;
}

export interface SharedBoardPatch {
  roundId?: string;
  seq?: number;
  phase?: SharedBoardPhase;
  phaseEndsAt?: number;
  resultFruitId?: string | null;
  recentResults?: { roundId: string; seq: number; fruitId: string }[];
}

export const FRUIT_MANOR_LEADER_LEASE_MS = 12_000;

interface BoardRow {
  game_type: string;
  round_id: string;
  seq: number;
  config_version: string;
  phase: string;
  phase_ends_at: string | number;
  result_fruit_id: string | null;
  recent_results: { roundId: string; seq: number; fruitId: string }[];
  leader_uid: string;
  leader_lease_until: string | number;
  created_at: string;
  updated_at: string;
}

interface BetRow {
  bet_id: string;
  round_id: string;
  uid: string;
  username: string;
  fruit_id: string;
  stake: number;
  multiplier: number;
  status: SharedBet['status'];
  payout: number;
  debit_ref: string;
  credit_ref: string | null;
  idempotency_key: string;
  created_at: string;
  settled_at: string | null;
}

type StreamEvent =
  | { type: 'board'; row: BoardRow }
  | { type: 'bets'; roundId: string; rows: BetRow[] };

function mapBoard(row: BoardRow): SharedBoard {
  return {
    roundId: row.round_id,
    seq: Number(row.seq),
    configVersion: row.config_version,
    phase: row.phase as SharedBoardPhase,
    phaseEndsAt: Number(row.phase_ends_at),
    resultFruitId: row.result_fruit_id,
    recentResults: Array.isArray(row.recent_results) ? row.recent_results : [],
    leaderUid: row.leader_uid,
    leaderLeaseUntil: Number(row.leader_lease_until),
  };
}

function mapBet(row: BetRow): SharedBet {
  return {
    betId: row.bet_id,
    roundId: row.round_id,
    uid: row.uid,
    username: row.username,
    fruitId: row.fruit_id,
    stake: Number(row.stake),
    multiplier: Number(row.multiplier),
    status: row.status,
    payout: Number(row.payout),
    debitRef: row.debit_ref,
    creditRef: row.credit_ref ?? undefined,
    createdAt: Date.parse(row.created_at),
  };
}

async function fmFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Sign in required.');
  const res = await fetch(liveApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  if (!isJson || text.trimStart().startsWith('<')) {
    throw new Error(
      `Fruit Manor API backend is not configured for ${location.origin}. Set VITE_API_BASE_URL to the deployed Express API origin.`
    );
  }
  if (!res.ok) {
    const body = JSON.parse(text) as { error?: string };
    throw new Error(body.error || `Fruit Manor request failed (${res.status}).`);
  }
  return JSON.parse(text) as T;
}

type StreamState = {
  listeners: Set<(event: StreamEvent) => void>;
  controller: AbortController;
};
const streams = new Map<string, StreamState>();

function getStream(): StreamState {
  let state = streams.get('fm');
  if (state) return state;

  const created: StreamState = {
    listeners: new Set(),
    controller: new AbortController(),
  };
  streams.set('fm', created);

  void (async () => {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;
    const res = await fetch(liveApiUrl('/api/fruit-manor/events'), {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: created.controller.signal,
    });
    if (!res.ok || !res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() ?? '';
      for (const chunk of chunks) {
        const line = chunk.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        try {
          const event = JSON.parse(line.slice(5).trim()) as StreamEvent;
          for (const listener of created.listeners) listener(event);
        } catch {
          /* ignore heartbeat / malformed frames */
        }
      }
    }
  })().catch(() => undefined);

  return created;
}

function releaseStream(state: StreamState): void {
  if (state.listeners.size === 0) {
    state.controller.abort();
    streams.delete('fm');
  }
}

// ── reads ────────────────────────────────────────────────────

export async function getFruitManorBoard(): Promise<SharedBoard | null> {
  const { board } = await fmFetch<{ board: BoardRow | null }>('/api/fruit-manor/board');
  return board ? mapBoard(board) : null;
}

export async function getFruitManorBets(roundId: string): Promise<SharedBet[]> {
  const { bets } = await fmFetch<{ bets: BetRow[] }>(
    `/api/fruit-manor/bets?roundId=${encodeURIComponent(roundId)}`
  );
  return (bets ?? []).map(mapBet);
}

/** This account's WON/REFUNDED bets that still have no wallet credit ref. */
export async function getFruitManorUncreditedBets(): Promise<SharedBet[]> {
  const { bets } = await fmFetch<{ bets: BetRow[] }>('/api/fruit-manor/bets/uncredited');
  return (bets ?? []).map(mapBet);
}

export function subscribeFruitManorBoard(
  onBoard: (board: SharedBoard | null) => void,
  onError?: (message: string) => void
): () => void {
  const state = getStream();
  const listener = (event: StreamEvent) => {
    if (event.type === 'board') onBoard(mapBoard(event.row));
  };
  state.listeners.add(listener);
  void getFruitManorBoard().then(onBoard).catch((err: unknown) => {
    onError?.(err instanceof Error ? err.message : String(err));
  });
  return () => {
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

export function subscribeFruitManorBets(
  roundId: string,
  onBets: (bets: SharedBet[]) => void,
  onError?: (message: string) => void
): () => void {
  const state = getStream();
  // The server sends only changed rows: keep the newest copy per bet and
  // always hand the engine the full list.
  const byId = new Map<string, SharedBet>();
  let closed = false;
  const publish = () => onBets([...byId.values()]);
  const listener = (event: StreamEvent) => {
    if (event.type === 'bets' && event.roundId === roundId) {
      for (const bet of (event.rows ?? []).map(mapBet)) byId.set(bet.betId, bet);
      publish();
    }
  };
  state.listeners.add(listener);
  void getFruitManorBets(roundId)
    .then((list) => {
      if (closed) return;
      for (const bet of list) if (!byId.has(bet.betId)) byId.set(bet.betId, bet);
      publish();
    })
    .catch((err: unknown) => {
      onError?.(err instanceof Error ? err.message : String(err));
    });
  return () => {
    closed = true;
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

// ── two-phase writes ─────────────────────────────────────────

export async function createFruitManorBetIntent(params: {
  betId: string;
  uid: string;
  username: string;
  fruitId: string;
  stake: number;
  multiplier: number;
  idempotencyKey: string;
}): Promise<SharedBet> {
  await assertGamePlayAllowed(params.uid);
  const { bet } = await fmFetch<{ bet: BetRow }>('/api/fruit-manor/bets/intent', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return mapBet(bet);
}

export async function confirmFruitManorBet(
  betId: string,
  debitRef: string
): Promise<void> {
  await fmFetch('/api/fruit-manor/bets/confirm', {
    method: 'POST',
    body: JSON.stringify({ betId, debitRef }),
  });
}

export async function voidFruitManorBet(betId: string): Promise<void> {
  await fmFetch('/api/fruit-manor/bets/void', {
    method: 'POST',
    body: JSON.stringify({ betId }),
  });
}

export async function refundFruitManorBet(betId: string): Promise<boolean> {
  const { ok } = await fmFetch<{ ok?: boolean }>('/api/fruit-manor/bets/refund', {
    method: 'POST',
    body: JSON.stringify({ betId }),
  });
  return ok === true;
}

export async function markFruitManorCredit(
  betId: string,
  creditRef: string
): Promise<void> {
  await fmFetch('/api/fruit-manor/bets/mark-credit', {
    method: 'POST',
    body: JSON.stringify({ betId, creditRef }),
  });
}
