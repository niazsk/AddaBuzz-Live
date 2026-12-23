import { auth } from '../lib/firebase';
import { liveApiUrl } from '../lib/apiBase';
import { assertGamePlayAllowed } from '../lib/gamePlayLock';
import type { GfCard } from '../games/goldenFlower/config';

// ─────────────────────────────────────────────────────────────
// Golden Flower transport: Express proxy → Supabase (service role).
// Board and bet slips live in Supabase; wallet debit/credit stays on
// Firebase and is performed by the browser via firestoreService helpers.
// ─────────────────────────────────────────────────────────────

export type GfBoardPhase = 'OPEN' | 'LOCKED' | 'DRAWN' | 'SETTLED' | 'VOIDED';

export interface GfBoard {
  roundId: string;
  seq: number;
  configVersion: string;
  phase: GfBoardPhase;
  phaseEndsAt: number;
  seatCards: Record<string, GfCard[]> | null;
  seatCats: Record<string, string> | null;
  winnerSeat: number | null;
  recentResults: { roundId: string; seq: number; seat: number }[];
  leaderUid: string;
  leaderLeaseUntil: number;
}

export interface GfBet {
  betId: string;
  roundId: string;
  uid: string;
  username: string;
  seat: number;
  stake: number;
  status: 'PENDING' | 'ACCEPTED' | 'WON' | 'LOST' | 'REFUNDED' | 'VOIDED';
  payout: number;
  debitRef: string;
  creditRef?: string;
  createdAt: number;
}

export interface GfRemoteConfig {
  enabled: boolean;
  openMs: number;
}

export const GF_LEADER_LEASE_MS = 12_000;

interface BoardRow {
  game_type: string;
  round_id: string;
  seq: number;
  config_version: string;
  phase: string;
  phase_ends_at: string | number;
  seat_cards: Record<string, GfCard[]> | null;
  seat_cats: Record<string, string> | null;
  winner_seat: number | null;
  recent_results: { roundId: string; seq: number; seat: number }[];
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
  seat: number;
  stake: number;
  status: GfBet['status'];
  payout: number;
  debit_ref: string;
  credit_ref: string | null;
  idempotency_key: string;
  created_at: string;
  settled_at: string | null;
}

type StreamEvent =
  | { type: 'board'; row: BoardRow }
  | { type: 'bets'; roundId: string; rows: BetRow[] }
  | { type: 'config'; config: GfRemoteConfig };

function mapBoard(row: BoardRow): GfBoard {
  return {
    roundId: row.round_id,
    seq: Number(row.seq),
    configVersion: row.config_version,
    phase: row.phase as GfBoardPhase,
    phaseEndsAt: Number(row.phase_ends_at),
    seatCards: row.seat_cards ?? null,
    seatCats: row.seat_cats ?? null,
    winnerSeat: row.winner_seat === null || row.winner_seat === undefined
      ? null
      : Number(row.winner_seat),
    recentResults: Array.isArray(row.recent_results) ? row.recent_results : [],
    leaderUid: row.leader_uid,
    leaderLeaseUntil: Number(row.leader_lease_until),
  };
}

function mapBet(row: BetRow): GfBet {
  return {
    betId: row.bet_id,
    roundId: row.round_id,
    uid: row.uid,
    username: row.username,
    seat: Number(row.seat),
    stake: Number(row.stake),
    status: row.status,
    payout: Number(row.payout),
    debitRef: row.debit_ref,
    creditRef: row.credit_ref ?? undefined,
    createdAt: Date.parse(row.created_at),
  };
}

// Server-clock offset. Every API/SSE response carries an HTTP `Date` header
// (the server's UTC clock), so we keep (server time - local time). Countdowns
// use gfServerNowMs() and stay correct even when the device clock is wrong.
let clockOffsetMs = 0;

export function gfServerNowMs(): number {
  return Date.now() + clockOffsetMs;
}

function noteServerDate(res: Response): void {
  const header = res.headers.get('date');
  if (!header) return;
  const serverMs = Date.parse(header);
  if (!Number.isFinite(serverMs)) return;
  const offset = serverMs - Date.now();
  // Ignore sub-second jitter from HTTP-date rounding.
  if (Math.abs(offset - clockOffsetMs) > 1000) clockOffsetMs = offset;
}

async function gfFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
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
  noteServerDate(res);
  const text = await res.text();
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  if (!isJson || text.trimStart().startsWith('<')) {
    throw new Error(
      `Golden Flower API backend is not configured for ${location.origin}. Set VITE_API_BASE_URL to the deployed Express API origin.`
    );
  }
  if (!res.ok) {
    const body = JSON.parse(text) as { error?: string };
    throw new Error(body.error || `Golden Flower request failed (${res.status}).`);
  }
  return JSON.parse(text) as T;
}

type StreamState = {
  listeners: Set<(event: StreamEvent) => void>;
  controller: AbortController;
};
const streams = new Map<string, StreamState>();

function getStream(): StreamState {
  let state = streams.get('gf');
  if (state) return state;

  const created: StreamState = {
    listeners: new Set(),
    controller: new AbortController(),
  };
  streams.set('gf', created);

  void (async () => {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;
    const res = await fetch(liveApiUrl('/api/golden-flower/events'), {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: created.controller.signal,
    });
    noteServerDate(res);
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
    streams.delete('gf');
  }
}

// ── reads ────────────────────────────────────────────────────

export async function getGfBoard(): Promise<GfBoard | null> {
  const { board } = await gfFetch<{ board: BoardRow | null }>('/api/golden-flower/board');
  return board ? mapBoard(board) : null;
}

export async function getGfBets(roundId: string): Promise<GfBet[]> {
  const { bets } = await gfFetch<{ bets: BetRow[] }>(
    `/api/golden-flower/bets?roundId=${encodeURIComponent(roundId)}`
  );
  return (bets ?? []).map(mapBet);
}

/** This account's WON/REFUNDED bets that still have no wallet credit ref. */
export async function getGfUncreditedBets(): Promise<GfBet[]> {
  const { bets } = await gfFetch<{ bets: BetRow[] }>('/api/golden-flower/bets/uncredited');
  return (bets ?? []).map(mapBet);
}

export async function getGfConfig(): Promise<GfRemoteConfig> {
  const { config } = await gfFetch<{ config: GfRemoteConfig }>('/api/golden-flower/config');
  return config ?? { enabled: true, openMs: 20000 };
}

export async function saveGfConfig(config: GfRemoteConfig): Promise<void> {
  await gfFetch('/api/golden-flower/config', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export function subscribeGfBoard(
  onBoard: (board: GfBoard | null) => void,
  onError?: (message: string) => void
): () => void {
  const state = getStream();
  const listener = (event: StreamEvent) => {
    if (event.type === 'board') onBoard(mapBoard(event.row));
  };
  state.listeners.add(listener);
  void getGfBoard().then(onBoard).catch((err: unknown) => {
    onError?.(err instanceof Error ? err.message : String(err));
  });
  return () => {
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

export function subscribeGfBets(
  roundId: string,
  onBets: (bets: GfBet[]) => void,
  onError?: (message: string) => void
): () => void {
  const state = getStream();
  // The server sends only changed rows: keep the newest copy per bet and
  // always hand the engine the full list.
  const byId = new Map<string, GfBet>();
  let closed = false;
  const publish = () => onBets([...byId.values()]);
  const listener = (event: StreamEvent) => {
    if (event.type === 'bets' && event.roundId === roundId) {
      for (const bet of (event.rows ?? []).map(mapBet)) byId.set(bet.betId, bet);
      publish();
    }
  };
  state.listeners.add(listener);
  void getGfBets(roundId)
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

export function subscribeGfConfig(
  onConfig: (config: GfRemoteConfig) => void,
  onError?: (message: string) => void
): () => void {
  const state = getStream();
  const listener = (event: StreamEvent) => {
    if (event.type === 'config') onConfig(event.config);
  };
  state.listeners.add(listener);
  void getGfConfig().then(onConfig).catch((err: unknown) => {
    onError?.(err instanceof Error ? err.message : String(err));
  });
  return () => {
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

// ── two-phase writes ─────────────────────────────────────────

export async function createGfBetIntent(params: {
  betId: string;
  uid: string;
  username: string;
  seat: number;
  stake: number;
  idempotencyKey: string;
}): Promise<GfBet> {
  await assertGamePlayAllowed(params.uid);
  const { bet } = await gfFetch<{ bet: BetRow }>('/api/golden-flower/bets/intent', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return mapBet(bet);
}

export async function confirmGfBet(betId: string, debitRef: string): Promise<void> {
  await gfFetch('/api/golden-flower/bets/confirm', {
    method: 'POST',
    body: JSON.stringify({ betId, debitRef }),
  });
}

export async function voidGfBet(betId: string): Promise<void> {
  await gfFetch('/api/golden-flower/bets/void', {
    method: 'POST',
    body: JSON.stringify({ betId }),
  });
}

export async function refundGfBet(betId: string): Promise<void> {
  await gfFetch('/api/golden-flower/bets/refund', {
    method: 'POST',
    body: JSON.stringify({ betId }),
  });
}

export async function markGfCredit(betId: string, creditRef: string): Promise<void> {
  await gfFetch('/api/golden-flower/bets/mark-credit', {
    method: 'POST',
    body: JSON.stringify({ betId, creditRef }),
  });
}
