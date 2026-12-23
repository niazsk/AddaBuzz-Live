import {
  GF_CHIPS,
  GF_CONFIG_VERSION,
  type GfCard,
} from './config';
import { classifySyncError } from '../../lib/sync';
import {
  confirmGfBet,
  createGfBetIntent,
  getGfUncreditedBets,
  markGfCredit,
  refundGfBet,
  GfBet,
  GfBoard,
  GfBoardPhase,
  GfRemoteConfig,
  subscribeGfBets,
  subscribeGfBoard,
  subscribeGfConfig,
  voidGfBet,
} from '../../services/goldenFlowerService';
import { gfServerNowMs } from '../../services/goldenFlowerService';
import { gameCoinCredit, gameCoinDebitMany } from '../../lib/firestoreService';

export type { GfRemoteConfig };

export const GF_DEFAULT_CONFIG: GfRemoteConfig = { enabled: true, openMs: 20_000 };

export interface GfHistoryEntry {
  historyId: string;
  roundId: string;
  seat: number;
  stake: number;
  outcome: 'WIN' | 'LOSS' | 'REFUND';
  payout: number;
  txRef: string;
  at: number;
}

export interface GfRound {
  roundId: string;
  seq: number;
  configVersion: string;
  phase: GfBoardPhase;
  seatCards: Record<string, GfCard[]> | null;
  seatCats: Record<string, string> | null;
  winnerSeat: number | null;
  bets: GfBet[];
}

export interface GfSnapshot {
  round: GfRound;
  phaseEndsAt: number;
  serverNow: number;
  recentResults: { roundId: string; seq: number; seat: number }[];
  history: GfHistoryEntry[];
  connected: boolean;
  isLeader: boolean;
  myBets: GfBet[];
  potBySeat: number[];
  myBySeat: number[];
  players: number;
  config: GfRemoteConfig;
  error: string | null;
}

export type GfEvent =
  | { type: 'phase'; phase: GfBoardPhase; roundId: string }
  | { type: 'drawn'; winnerSeat: number; roundId: string }
  | {
      type: 'settled';
      roundId: string;
      winnerSeat: number;
      totalStake: number;
      totalPayout: number;
      net: number;
      wins: number;
    }
  | { type: 'betsAccepted'; bet: GfBet }
  | { type: 'betCancelled'; refunded: number }
  | { type: 'rejected'; reason: string };

export interface PlaceBetResult {
  ok: boolean;
  reason?: string;
  bet?: GfBet;
}

interface PendingCredit {
  key: string;
  amount: number;
  reason: string;
  betId?: string;
}

interface DebitJob {
  stake: number;
  reason: string;
  key: string;
  resolve: (debitRef: string) => void;
  reject: (error: unknown) => void;
}

const HISTORY_CAP = 200;
const RESULTS_CAP = 30;
const SETTLED_TRACK_CAP = 600;

function randId(prefix: string): string {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  return `${prefix}${buf[0].toString(36)}${buf[1].toString(36)}`.toUpperCase();
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full/blocked — game continues in-memory for this session.
  }
}

export function loadGfHistory(uid: string): GfHistoryEntry[] {
  return readJson<GfHistoryEntry[]>(`gf_history_${uid}`, []);
}

export class GfBoardEngine {
  private uid: string;
  private username: string;
  private listeners = new Set<(snap: GfSnapshot) => void>();
  private eventListeners = new Set<(ev: GfEvent) => void>();
  private timer: number | null = null;
  private destroyed = false;
  private connected = false;

  private board: GfBoard | null = null;
  private bets: GfBet[] = [];
  private config: GfRemoteConfig = GF_DEFAULT_CONFIG;
  private boardUnsub: (() => void) | null = null;
  private betsUnsub: (() => void) | null = null;
  private configUnsub: (() => void) | null = null;
  private betsRoundId = '';

  private leaderBusy = false;
  private settleBusy = false;
  private pendingBusy = false;
  private lastAttempt = 0;
  private lastClaimAttempt = 0;
  private lastAdvanceAttempt = 0;
  private syncFailures = 0;
  private syncBackoffUntil = 0;

  private prevPhase: GfBoardPhase | null = null;
  private prevWinner: number | null = null;
  private settledRoundId = '';
  private lastError: string | null = null;

  private history: GfHistoryEntry[];
  private pending: PendingCredit[];
  private settledBetIds: string[];
  private idempotency = new Map<string, PlaceBetResult>();
  private lastReconcileAt = 0;
  /** Wallet debits waiting to be written together in one transaction. */
  private debitQueue: DebitJob[] = [];
  private debitBusy = false;
  /** Optimistically-shown slips not yet accepted by the server. */
  private inflight = new Map<string, GfBet>();

  constructor(uid: string, username: string) {
    this.uid = uid;
    this.username = username;
    this.history = loadGfHistory(uid);
    this.pending = readJson<PendingCredit[]>(this.key('pending'), []);
    this.settledBetIds = readJson<string[]>(this.key('settledBets'), []);

    this.boardUnsub = subscribeGfBoard(
      (board) => {
        this.connected = true;
        const prev = this.board;
        this.board = board;
        if (board && board.roundId !== this.betsRoundId) {
          this.watchRound(board.roundId);
        }
        if (board && prev && prev.roundId !== board.roundId) {
          this.idempotency.clear();
        }
        this.detectEvents(prev, board);
        this.emit();
      },
      (message) => {
        this.lastError = this.describeError(message);
        this.emit();
      }
    );

    this.configUnsub = subscribeGfConfig((config) => {
      this.config = config;
      this.emit();
    });

    this.timer = window.setInterval(() => this.tick(), 400);
    void this.processPending();
    this.lastReconcileAt = Date.now();
    void this.reconcileUncreditedBets();
  }

  private key(name: string): string {
    return `gf_${name}_${this.uid}`;
  }

  private watchRound(roundId: string) {
    this.betsUnsub?.();
    this.betsUnsub = null;
    this.betsRoundId = roundId;
    this.bets = [];
    if (!roundId) return;
    this.betsUnsub = subscribeGfBets(
      roundId,
      (list) => {
        this.applyBets(list);
        this.emit();
        void this.settleMyBets();
      },
      (message) => {
        this.lastError = this.describeError(message);
        this.emit();
      }
    );
  }

  // Server rows are authoritative, but a just-placed bet is PENDING in
  // Supabase (or not written yet). Keep showing the optimistic slip until the
  // server accepts it instead of letting it vanish for a few seconds.
  private applyBets(server: GfBet[]) {
    const shown = server.filter((b) => !(this.inflight.has(b.betId) && b.status === 'PENDING'));
    const ids = new Set(shown.map((b) => b.betId));
    const extras = [...this.inflight.values()].filter(
      (b) => b.roundId === this.betsRoundId && !ids.has(b.betId)
    );
    this.bets = [...shown, ...extras];
  }

  subscribe(cb: (snap: GfSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.snapshot());
    return () => this.listeners.delete(cb);
  }

  onEvent(cb: (ev: GfEvent) => void): () => void {
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  snapshot(): GfSnapshot {
    const board = this.board;
    const accepted = this.bets.filter((b) => b.status === 'ACCEPTED');
    const myBets = accepted.filter((b) => b.uid === this.uid);
    const potBySeat = [0, 0, 0];
    const myBySeat = [0, 0, 0];
    accepted.forEach((b) => {
      if (b.seat >= 0 && b.seat <= 2) potBySeat[b.seat] += b.stake;
    });
    myBets.forEach((b) => {
      if (b.seat >= 0 && b.seat <= 2) myBySeat[b.seat] += b.stake;
    });
    const players = new Set(this.bets.map((b) => b.uid)).size;

    return {
      round: {
        roundId: board?.roundId ?? '',
        seq: board?.seq ?? 0,
        configVersion: board?.configVersion ?? GF_CONFIG_VERSION,
        phase: board?.phase ?? 'OPEN',
        seatCards: (board?.seatCards as Record<string, GfCard[]> | null) ?? null,
        seatCats: board?.seatCats ?? null,
        winnerSeat: board?.winnerSeat ?? null,
        bets: accepted,
      },
      phaseEndsAt: board?.phaseEndsAt ?? 0,
      serverNow: Date.now(),
      recentResults: board?.recentResults ?? [],
      history: this.history,
      connected: this.connected,
      isLeader: board?.leaderUid === this.uid,
      myBets,
      potBySeat,
      myBySeat,
      players,
      config: this.config,
      error: this.lastError,
    };
  }

  private describeError(raw: unknown): string {
    const text = (raw instanceof Error ? raw.message : String(raw)).replace(
      /^Firebase(Error)?:\s*/i,
      ''
    );
    try {
      const info = JSON.parse(text) as {
        error?: string;
        authInfo?: { emailVerified?: boolean };
      };
      const message = info.error ?? text;
      if (/permission|insufficient/i.test(message)) {
        return info.authInfo?.emailVerified === false
          ? 'Your email is not verified — the shared board rejected the write. Verify your email and reload.'
          : 'Shared board permission denied — the security rules rejected the write.';
      }
      return message.slice(0, 200);
    } catch {
      return text.slice(0, 200);
    }
  }

  private emit() {
    const snap = this.snapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  private fire(ev: GfEvent) {
    this.eventListeners.forEach((cb) => cb(ev));
  }

  private detectEvents(prev: GfBoard | null, next: GfBoard | null) {
    if (!next) return;
    if (next.phase !== this.prevPhase) {
      this.prevPhase = next.phase;
      this.fire({ type: 'phase', phase: next.phase, roundId: next.roundId });
    }
    if (next.winnerSeat !== null && next.winnerSeat !== this.prevWinner) {
      this.prevWinner = next.winnerSeat;
      this.fire({ type: 'drawn', winnerSeat: next.winnerSeat, roundId: next.roundId });
    }
    if (prev && prev.roundId !== next.roundId && next.seq > prev.seq) {
      this.prevWinner = null;
      this.settledRoundId = '';
    }
  }

  private noteSyncResult(error?: unknown) {
    if (error === undefined) {
      this.syncFailures = 0;
      this.syncBackoffUntil = 0;
      return;
    }
    if (classifySyncError(error) === 'fatal') return;
    this.syncFailures += 1;
    this.syncBackoffUntil =
      Date.now() + Math.min(10000 * 2 ** (this.syncFailures - 1), 120000);
  }

  private async tick() {
    if (this.destroyed) return;
    const now = Date.now();
    this.emit();
    // Wins resolved after the last check are retried while the screen stays
    // open - no reopen needed.
    if (now - this.lastReconcileAt > 60_000) {
      this.lastReconcileAt = now;
      void this.reconcileUncreditedBets();
    }
    if (now < this.syncBackoffUntil) return;

    // The server owns the round clock, dealing and leader lease now; clients
    // only observe the board and settle their own bets.
    if (!this.board) return;

    if (this.board.winnerSeat !== null || this.board.phase === 'VOIDED') {
      void this.settleMyBets();
    }

    if (this.pending.length && now - this.lastAttempt > 5000) {
      this.lastAttempt = now;
      void this.processPending();
    }
  }

  private async settleMyBets() {
    const board = this.board;
    if (!board || this.settleBusy || this.destroyed) return;
    const roundId = board.roundId;
    const voided = board.phase === 'VOIDED';
    const winner = board.winnerSeat;
    if (!voided && winner === null) return;

    // The server resolves statuses in Supabase. Each player credits their
    // own wins/refunds on the Firebase wallet with an idempotency key, then
    // writes the credit reference back to the bet slip.
    const mine = this.bets.filter((b) => {
      if (b.roundId !== roundId || b.uid !== this.uid) return false;
      // In-flight slips are not server-accepted yet - never settle them.
      if (this.inflight.has(b.betId)) return false;
      if (this.settledBetIds.includes(b.betId)) return false;
      if (b.status === 'ACCEPTED') return true;
      return (b.status === 'WON' || b.status === 'REFUNDED') && !b.creditRef;
    });
    if (!mine.length) return;

    this.settleBusy = true;
    try {
      let totalStake = 0;
      let totalPayout = 0;
      let wins = 0;

      for (const bet of mine) {
        totalStake += bet.stake;
        const at = Date.now();
        const shouldRefund = voided || bet.status === 'REFUNDED';

        if (shouldRefund) {
          const key = `gf-r-${bet.betId}`;
          if (bet.status === 'ACCEPTED') {
            await refundGfBet(bet.betId).catch(() => undefined);
          }
          this.creditOrQueue(
            bet.betId,
            bet.stake,
            `Golden Flower refund ${roundId} (round voided)`,
            key
          );
          this.recordHistory({
            historyId: randId('GF-H-'),
            roundId,
            seat: bet.seat,
            stake: bet.stake,
            outcome: 'REFUND',
            payout: bet.stake,
            txRef: key,
            at,
          });
          this.markSettled(bet.betId);
          continue;
        }

        const shouldWin = bet.status === 'WON';
        if (shouldWin) {
          const payout = bet.payout > 0 ? bet.payout : Math.floor((bet.stake * 298) / 100);
          const key = `gf-w-${bet.betId}`;
          this.creditOrQueue(
            bet.betId,
            payout,
            `Golden Flower win ${roundId} · seat ${bet.seat} x2.98`,
            key
          );
          totalPayout += payout;
          wins += 1;
          this.recordHistory({
            historyId: randId('GF-H-'),
            roundId,
            seat: bet.seat,
            stake: bet.stake,
            outcome: 'WIN',
            payout,
            txRef: key,
            at,
          });
          this.markSettled(bet.betId);
        } else if (bet.status !== 'ACCEPTED') {
          this.recordHistory({
            historyId: randId('GF-H-'),
            roundId,
            seat: bet.seat,
            stake: bet.stake,
            outcome: 'LOSS',
            payout: 0,
            txRef: bet.debitRef,
            at,
          });
          this.markSettled(bet.betId);
        }
        if (this.destroyed) return;
      }

      if (!voided && winner !== null && this.settledRoundId !== roundId) {
        this.settledRoundId = roundId;
        this.fire({
          type: 'settled',
          roundId,
          winnerSeat: winner,
          totalStake,
          totalPayout,
          net: totalPayout - totalStake,
          wins,
        });
      }
      this.emit();
    } finally {
      this.settleBusy = false;
    }
  }

  private recordHistory(entry: GfHistoryEntry) {
    if (this.history.some((h) => h.txRef === entry.txRef && h.roundId === entry.roundId)) return;
    this.history = [entry, ...this.history].slice(0, HISTORY_CAP);
    writeJson(this.key('history'), this.history);
  }

  private markSettled(betId: string) {
    if (this.settledBetIds.includes(betId)) return;
    this.settledBetIds = [betId, ...this.settledBetIds].slice(0, SETTLED_TRACK_CAP);
    writeJson(this.key('settledBets'), this.settledBetIds);
  }

  private creditOrQueue(betId: string, amount: number, reason: string, key: string) {
    void (async () => {
      try {
        await gameCoinCredit(this.uid, amount, reason, key);
        if (betId) await markGfCredit(betId, key).catch(() => undefined);
      } catch {
        this.pending.push({ betId, key, amount, reason });
        this.persistLedger();
      }
    })();
  }

  private persistLedger() {
    writeJson(this.key('pending'), this.pending);
    writeJson(this.key('history'), this.history);
  }

  private async processPending() {
    if (this.pendingBusy || this.destroyed || !this.pending.length) return;
    this.pendingBusy = true;
    try {
      while (this.pending.length && !this.destroyed) {
        const item = this.pending[0];
        try {
          await gameCoinCredit(this.uid, item.amount, item.reason, item.key);
          if (item.betId) await markGfCredit(item.betId, item.key);
        } catch {
          break;
        }
        this.pending.shift();
        this.persistLedger();
      }
    } finally {
      this.pendingBusy = false;
    }
  }

  /**
   * Coalesces wallet debits: every job queued while a write is in flight is
   * debited together in the next single transaction, so a burst of taps
   * updates the balance once instead of once per bet.
   */
  private enqueueDebit(job: DebitJob) {
    this.debitQueue.push(job);
    if (this.debitBusy) return;
    this.debitBusy = true;
    void (async () => {
      try {
        while (this.debitQueue.length) {
          // Small coalescing window so near-simultaneous taps share a write.
          await new Promise((resolve) => window.setTimeout(resolve, 60));
          const batch = this.debitQueue.splice(0, this.debitQueue.length);
          try {
            const refs = await gameCoinDebitMany(
              this.uid,
              batch.map((j) => ({ amount: j.stake, reason: j.reason, idempotencyKey: j.key }))
            );
            batch.forEach((j) => {
              const ref = refs.get(j.key);
              if (ref) j.resolve(ref);
              else j.reject(new Error('Insufficient Coins.'));
            });
          } catch (error) {
            batch.forEach((j) => j.reject(error));
          }
        }
      } finally {
        this.debitBusy = false;
      }
    })();
  }

  /**
   * Wins/refunds are credited by the client, so an early exit (app closed,
   * another device, cleared storage) could strand them. On every mount, pull
   * this account's WON/REFUNDED bets with no credit ref and pay them with the
   * same idempotent keys the settle loop uses - never twice, never lost.
   */
  private async reconcileUncreditedBets() {
    try {
      const list = await getGfUncreditedBets();
      if (this.destroyed || !list.length) return;
      for (const b of list) {
        const key = b.status === 'WON' ? `gf-w-${b.betId}` : `gf-r-${b.betId}`;
        const amount =
          b.status === 'WON'
            ? b.payout > 0
              ? b.payout
              : Math.floor((b.stake * 298) / 100)
            : b.stake;
        if (amount <= 0) continue;
        this.creditOrQueue(
          b.betId,
          amount,
          `Golden Flower ${b.status === 'WON' ? 'win' : 'refund'} ${b.roundId} (reconcile)`,
          key
        );
        this.recordHistory({
          historyId: randId('GF-H-'),
          roundId: b.roundId,
          seat: b.seat,
          stake: b.stake,
          outcome: b.status === 'WON' ? 'WIN' : 'REFUND',
          payout: amount,
          txRef: key,
          at: Date.now(),
        });
        this.markSettled(b.betId);
      }
      this.emit();
    } catch {
      // Offline or API down - the next mount retries.
    }
  }

  async placeBet(
    seat: number,
    stake: number,
    availableBalance: number,
    idempotencyKey: string
  ): Promise<PlaceBetResult> {
    const cached = this.idempotency.get(idempotencyKey);
    if (cached) return cached;

    const fail = (reason: string): PlaceBetResult => {
      const res = { ok: false, reason };
      this.fire({ type: 'rejected', reason });
      return res;
    };

    const board = this.board;
    if (!board) return fail('Connecting to the shared board — try again in a moment.');
    if (!this.config.enabled) return fail('Golden Flower is paused by the admin right now.');
    if (board.phase !== 'OPEN' || gfServerNowMs() >= board.phaseEndsAt) {
      return fail('Betting is closed for this round.');
    }
    if (!Number.isInteger(seat) || seat < 0 || seat > 2) return fail('Pick seat A, B or C.');
    if (!(GF_CHIPS as readonly number[]).includes(stake)) {
      return fail('Pick a chip from the rail.');
    }
    if (stake > availableBalance) return fail('Not enough Coins for this chip.');

    const betId = randId('GF-B-');
    // Optimistic: show the bet instantly - the wallet write and the server
    // confirmation finish in the background.
    const optimistic: GfBet = {
      betId,
      roundId: board.roundId,
      uid: this.uid,
      username: this.username,
      seat,
      stake,
      status: 'ACCEPTED',
      payout: 0,
      debitRef: '',
      createdAt: Date.now(),
    };
    const res: PlaceBetResult = { ok: true, bet: optimistic };
    this.idempotency.set(idempotencyKey, res);
    this.bets = [...this.bets.filter((b) => b.betId !== betId), optimistic];
    this.inflight.set(betId, optimistic);
    this.emit();
    this.fire({ type: 'betsAccepted', bet: optimistic });

    const abortBet = async (error: unknown, debitRef: string, roundId: string) => {
      if (debitRef) {
        // Debit succeeded but confirmation failed. The slip can never
        // resolve, so void/refund it server-side, then return the stake.
        await voidGfBet(betId).catch(() => undefined);
        await refundGfBet(betId).catch(() => undefined);
        this.creditOrQueue(
          betId,
          stake,
          `Golden Flower refund ${roundId} (bet failed)`,
          `gf-r-${betId}`
        );
      } else {
        await voidGfBet(betId).catch(() => undefined);
      }
      this.idempotency.delete(idempotencyKey);
      this.inflight.delete(betId);
      this.bets = this.bets.filter((b) => b.betId !== betId);
      this.emit();
      this.fire({
        type: 'rejected',
        reason: error instanceof Error ? error.message : 'Bet failed — try again.',
      });
    };

    // Reserve the slip immediately (Supabase rows don't contend); only the
    // wallet commit is coalesced through the serial debit queue.
    void (async () => {
      let intentRoundId = board.roundId;
      try {
        const intent = await createGfBetIntent({
          betId,
          uid: this.uid,
          username: this.username,
          seat,
          stake,
          idempotencyKey,
        });
        intentRoundId = intent.roundId;
      } catch (error) {
        await abortBet(error, '', intentRoundId);
        return;
      }
      let debitRef = '';
      try {
        // 2) debit the Firebase wallet with the same idempotency key
        debitRef = await new Promise<string>((resolve, reject) =>
          this.enqueueDebit({
            stake,
            reason: `Golden Flower bet ${intentRoundId} · seat ${'ABC'[seat]}`,
            key: idempotencyKey,
            resolve,
            reject,
          })
        );
        // 3) promote the slip to ACCEPTED
        await confirmGfBet(betId, debitRef);
        this.inflight.delete(betId);
        this.bets = this.bets.map((b) =>
          b.betId === betId ? { ...b, roundId: intentRoundId, debitRef } : b
        );
        this.emit();
      } catch (error) {
        await abortBet(error, debitRef, intentRoundId);
      }
    })();
    return res;
  }

  cancelLastBet(): { ok: boolean; refunded: number; reason?: string } {
    const board = this.board;
    if (!board || board.phase !== 'OPEN' || gfServerNowMs() >= board.phaseEndsAt) {
      return { ok: false, refunded: 0, reason: 'Undo is only allowed while betting is open.' };
    }
    const mine = this.bets.filter(
      (b) =>
        b.roundId === board.roundId &&
        b.uid === this.uid &&
        b.status === 'ACCEPTED' &&
        !this.inflight.has(b.betId)
    );
    if (!mine.length) return { ok: false, refunded: 0, reason: 'No bet to undo.' };
    const bet = mine[mine.length - 1];
    const key = `gf-r-${bet.betId}`;
    this.pending.push({
      betId: bet.betId,
      key,
      amount: bet.stake,
      reason: `Golden Flower refund ${bet.roundId} (cancelled)`,
    });
    this.recordHistory({
      historyId: randId('GF-H-'),
      roundId: bet.roundId,
      seat: bet.seat,
      stake: bet.stake,
      outcome: 'REFUND',
      payout: bet.stake,
      txRef: key,
      at: Date.now(),
    });
    this.markSettled(bet.betId);
    void refundGfBet(bet.betId).catch(() => undefined);
    this.persistLedger();
    void this.processPending();
    this.fire({ type: 'betCancelled', refunded: bet.stake });
    this.emit();
    return { ok: true, refunded: bet.stake };
  }

  destroy() {
    this.destroyed = true;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.boardUnsub?.();
    this.betsUnsub?.();
    this.configUnsub?.();
    this.persistLedger();
    this.listeners.clear();
    this.eventListeners.clear();
  }
}