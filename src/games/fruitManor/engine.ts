import { FRUIT_MANOR_CONFIG, FruitId, fruitProbability } from './config';
import { classifySyncError } from '../../lib/sync';
import {
  confirmFruitManorBet,
  createFruitManorBetIntent,
  getFruitManorUncreditedBets,
  markFruitManorCredit,
  refundFruitManorBet,
  SharedBet,
  SharedBoard,
  SharedBoardPhase,
  subscribeFruitManorBets,
  subscribeFruitManorBoard,
  voidFruitManorBet,
} from '../../services/fruitManorService';
import { gameCoinCredit, gameCoinDebitMany } from '../../lib/firestoreService';

export type RoundPhase = SharedBoardPhase;

export interface FmBet {
  betId: string;
  roundId: string;
  uid: string;
  username: string;
  fruitId: FruitId;
  stake: number;
  multiplier: number;
  status: 'PENDING' | 'ACCEPTED' | 'WON' | 'LOST' | 'REFUNDED' | 'VOIDED';
  payout: number;
  debitRef: string;
  creditRef?: string;
  acceptedAt: number;
}

export interface FmHistoryEntry {
  historyId: string;
  roundId: string;
  fruitId: FruitId;
  stake: number;
  multiplier: number;
  outcome: 'WIN' | 'LOSS' | 'REFUND';
  payout: number;
  txRef: string;
  at: number;
}

export interface FmRound {
  roundId: string;
  seq: number;
  configVersion: string;
  phase: RoundPhase;
  resultFruitId?: FruitId;
  /** Every bet placed on this shared round, from all players. */
  bets: FmBet[];
}

export interface FmRecentResult {
  roundId: string;
  seq: number;
  fruitId: FruitId;
}

export interface FmSnapshot {
  round: FmRound;
  phaseEndsAt: number;
  serverNow: number;
  recentResults: FmRecentResult[];
  history: FmHistoryEntry[];
  paused: boolean;
  connected: boolean;
  isLeader: boolean;
  /** This player's own bets on the current round. */
  myBets: FmBet[];
  poolByFruit: Record<string, number>;
  poolStake: number;
  myStake: number;
  players: number;
  /** Last shared-board error, if any (shown in the UI for quick diagnosis). */
  error: string | null;
}

export type FmEvent =
  | { type: 'phase'; phase: RoundPhase; roundId: string }
  | { type: 'drawn'; fruitId: FruitId; roundId: string }
  | {
      type: 'settled';
      roundId: string;
      resultFruitId: FruitId;
      totalStake: number;
      totalPayout: number;
      net: number;
      wins: number;
      bets: FmBet[];
    }
  | { type: 'betsAccepted'; bets: FmBet[]; total: number }
  | { type: 'betsCancelled'; refunded: number }
  | { type: 'rejected'; reason: string };

export interface PlaceBetsResult {
  ok: boolean;
  reason?: string;
  bet?: FmBet;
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

const CFG = FRUIT_MANOR_CONFIG;
const HISTORY_CAP = 200;
const RESULTS_CAP = 30;
const SETTLED_TRACK_CAP = 600;
const FIRST_SEQ = 1041;

function randId(prefix: string): string {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  return `${prefix}${buf[0].toString(36)}${buf[1].toString(36)}`.toUpperCase();
}

// Server-style secure draw: uniform crypto random mapped through the
// versioned probability table. The leader draws, everyone sees the result.
function drawFruit(): FruitId {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const r = buf[0] / 4294967296;
  let acc = 0;
  for (const f of CFG.fruits) {
    acc += fruitProbability(f.fruitId);
    if (r < acc) return f.fruitId;
  }
  return CFG.fruits[CFG.fruits.length - 1].fruitId;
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

export function loadFmHistory(uid: string): FmHistoryEntry[] {
  return readJson<FmHistoryEntry[]>(`fm_history_${uid}`, []);
}

function mapBet(b: SharedBet): FmBet {
  return {
    betId: b.betId,
    roundId: b.roundId,
    uid: b.uid,
    username: b.username,
    fruitId: b.fruitId as FruitId,
    stake: b.stake,
    multiplier: b.multiplier,
    status: b.status,
    payout: b.payout,
    debitRef: b.debitRef,
    creditRef: b.creditRef,
    acceptedAt: b.createdAt,
  };
}

export class FruitManorEngine {
  private uid: string;
  private username: string;
  private listeners = new Set<(snap: FmSnapshot) => void>();
  private eventListeners = new Set<(ev: FmEvent) => void>();
  private timer: number | null = null;
  private destroyed = false;
  private paused = false;
  private connected = false;

  private board: SharedBoard | null = null;
  private bets: SharedBet[] = [];
  private boardUnsub: (() => void) | null = null;
  private betsUnsub: (() => void) | null = null;
  private betsRoundId = '';

  private leaderBusy = false;
  private settleBusy = false;
  private pendingBusy = false;
  private lastAttempt = 0;
  private lastClaimAttempt = 0;
  private lastAdvanceAttempt = 0;
  private syncFailures = 0;
  private syncBackoffUntil = 0;

  private prevPhase: RoundPhase | null = null;
  private prevResult: FruitId | null = null;
  private settledRoundId = '';
  private lastError: string | null = null;

  private history: FmHistoryEntry[];
  private pending: PendingCredit[];
  private settledBetIds: string[];
  private idempotency = new Map<string, PlaceBetsResult>();
  /** Wallet debits waiting to be written together in one transaction. */
  private debitQueue: DebitJob[] = [];
  private debitBusy = false;
  /** Optimistically-shown slips not yet accepted by the server. */
  private inflight = new Map<string, SharedBet>();
  private lastReconcileAt = 0;

  constructor(uid: string, username: string) {
    this.uid = uid;
    this.username = username;
    this.history = loadFmHistory(uid);
    this.pending = readJson<PendingCredit[]>(this.key('pending'), []);
    this.settledBetIds = readJson<string[]>(this.key('settledBets'), []);

    // One-time migration: demo-era ledger entries carry fake refs, so they
    // never mix with real Coin transactions.
    if (!readJson<boolean>(this.key('liveMigrated'), false)) {
      this.history = [];
      writeJson(this.key('liveMigrated'), true);
      writeJson(this.key('history'), this.history);
      try {
        localStorage.removeItem(this.key('wallet'));
      } catch {
        // ignore
      }
    }

    this.boardUnsub = subscribeFruitManorBoard(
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

    this.timer = window.setInterval(() => this.tick(), 400);
    void this.processPending();
    this.lastReconcileAt = Date.now();
    void this.reconcileUncreditedBets();
  }

  private key(name: string): string {
    return `fm_${name}_${this.uid}`;
  }

  private watchRound(roundId: string) {
    this.betsUnsub?.();
    this.betsUnsub = null;
    this.betsRoundId = roundId;
    this.bets = [];
    if (!roundId) return;
    this.betsUnsub = subscribeFruitManorBets(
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
  private applyBets(server: SharedBet[]) {
    const shown = server.filter((b) => !(this.inflight.has(b.betId) && b.status === 'PENDING'));
    const ids = new Set(shown.map((b) => b.betId));
    const extras = [...this.inflight.values()].filter(
      (b) => b.roundId === this.betsRoundId && !ids.has(b.betId)
    );
    this.bets = [...shown, ...extras];
  }

  private myAcceptedBets(): FmBet[] {
    return this.bets
      .filter((b) => b.uid === this.uid && b.status === 'ACCEPTED')
      .map(mapBet);
  }

  private watchBetsFor(roundId: string): FmBet[] {
    return this.bets.filter((b) => b.roundId === roundId && b.uid === this.uid).map(mapBet);
  }

  subscribe(cb: (snap: FmSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.snapshot());
    return () => this.listeners.delete(cb);
  }

  onEvent(cb: (ev: FmEvent) => void): () => void {
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  private phase(): RoundPhase {
    return this.board?.phase ?? 'SCHEDULED';
  }

  snapshot(): FmSnapshot {
    const board = this.board;
    const allBets = this.bets.map(mapBet);
    const accepted = allBets.filter((b) => b.status === 'ACCEPTED');
    const myBets = accepted.filter((b) => b.uid === this.uid);
    const poolByFruit: Record<string, number> = {};
    CFG.fruits.forEach((f) => {
      poolByFruit[f.fruitId] = 0;
    });
    accepted.forEach((b) => {
      poolByFruit[b.fruitId] = (poolByFruit[b.fruitId] ?? 0) + b.stake;
    });
    const players = new Set(allBets.map((b) => b.uid)).size;

    return {
      round: {
        roundId: board?.roundId ?? '',
        seq: board?.seq ?? 0,
        configVersion: board?.configVersion ?? CFG.configVersion,
        phase: board?.phase ?? 'SCHEDULED',
        resultFruitId: (board?.resultFruitId as FruitId | null) ?? undefined,
        bets: accepted,
      },
      phaseEndsAt: board?.phaseEndsAt ?? 0,
      serverNow: Date.now(),
      recentResults: (board?.recentResults ?? []).map((r) => ({
        roundId: r.roundId,
        seq: r.seq,
        fruitId: r.fruitId as FruitId,
      })),
      history: this.history,
      paused: this.paused,
      connected: this.connected,
      isLeader: board?.leaderUid === this.uid,
      myBets,
      poolByFruit,
      poolStake: accepted.reduce((s, b) => s + b.stake, 0),
      myStake: myBets.reduce((s, b) => s + b.stake, 0),
      players,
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

  private fire(ev: FmEvent) {
    this.eventListeners.forEach((cb) => cb(ev));
  }

  private detectEvents(prev: SharedBoard | null, next: SharedBoard | null) {
    if (!next) return;
    if (next.phase !== this.prevPhase) {
      this.prevPhase = next.phase;
      this.fire({ type: 'phase', phase: next.phase, roundId: next.roundId });
    }
    const result = (next.resultFruitId as FruitId | null) ?? null;
    if (result && result !== this.prevResult) {
      this.prevResult = result;
      this.fire({ type: 'drawn', fruitId: result, roundId: next.roundId });
    }
    if (prev && prev.roundId !== next.roundId && next.seq > prev.seq) {
      this.prevResult = null;
      this.settledRoundId = '';
    }
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.emit();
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

    if (this.paused) return;

    // The server owns the round clock and leader lease now; clients only
    // observe the board and settle their own bets.
    if (!this.board) return;

    if (this.board.resultFruitId || this.board.phase === 'VOIDED') {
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
    const result = (board.resultFruitId as FruitId | null) ?? null;
    if (!voided && !result) return;

    // The server resolves statuses in Supabase. Each player credits their
    // own wins/refunds on the Firebase wallet with an idempotency key, then
    // writes the credit reference back to the bet slip.
    const mine = this.watchBetsFor(roundId).filter((b) => {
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
      const settled: FmBet[] = [];

      for (const bet of mine) {
        totalStake += bet.stake;
        const at = Date.now();
        const shouldRefund = voided || bet.status === 'REFUNDED';

        if (shouldRefund) {
          const key = `fm-r-${bet.betId}`;
          if (bet.status === 'ACCEPTED') {
            // Credit only after the server accepted the refund - otherwise the
            // bet is still live and would be paid twice (or paid without a win).
            const refunded = await refundFruitManorBet(bet.betId).catch(() => false);
            if (!refunded) continue;
          }
          this.creditOrQueue(bet.betId, bet.stake, `Fruit Manor refund ${roundId} (round voided)`, key);
          this.recordHistory({
            historyId: randId('FM-H-'),
            roundId,
            fruitId: bet.fruitId,
            stake: bet.stake,
            multiplier: bet.multiplier,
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
          const payout = bet.payout > 0 ? bet.payout : bet.stake * bet.multiplier;
          const key = `fm-w-${bet.betId}`;
          this.creditOrQueue(
            bet.betId,
            payout,
            `Fruit Manor win ${roundId} · ${bet.fruitId} x${bet.multiplier}`,
            key
          );
          totalPayout += payout;
          wins += 1;
          this.recordHistory({
            historyId: randId('FM-H-'),
            roundId,
            fruitId: bet.fruitId,
            stake: bet.stake,
            multiplier: bet.multiplier,
            outcome: 'WIN',
            payout,
            txRef: key,
            at,
          });
          this.markSettled(bet.betId);
          settled.push({ ...bet, status: 'WON', payout, creditRef: key });
        } else if (bet.status !== 'ACCEPTED') {
          this.recordHistory({
            historyId: randId('FM-H-'),
            roundId,
            fruitId: bet.fruitId,
            stake: bet.stake,
            multiplier: bet.multiplier,
            outcome: 'LOSS',
            payout: 0,
            txRef: bet.debitRef,
            at,
          });
          this.markSettled(bet.betId);
          settled.push({ ...bet, status: 'LOST', payout: 0 });
        }
        if (this.destroyed) return;
      }

      if (!voided && settled.length && this.settledRoundId !== roundId) {
        this.settledRoundId = roundId;
        this.fire({
          type: 'settled',
          roundId,
          resultFruitId: result as FruitId,
          totalStake,
          totalPayout,
          net: totalPayout - totalStake,
          wins,
          bets: settled,
        });
      }
      this.emit();
    } finally {
      this.settleBusy = false;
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

  private recordHistory(entry: FmHistoryEntry) {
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
        if (betId) await markFruitManorCredit(betId, key).catch(() => undefined);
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
          if (item.betId) await markFruitManorCredit(item.betId, item.key);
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
   * Wins/refunds are credited by the client, so an early exit (app closed,
   * another device, cleared storage) could strand them. On every mount, pull
   * this account's WON/REFUNDED bets with no credit ref and pay them with the
   * same idempotent keys the settle loop uses - never twice, never lost.
   */
  private async reconcileUncreditedBets() {
    try {
      const list = await getFruitManorUncreditedBets();
      if (this.destroyed || !list.length) return;
      for (const b of list) {
        const key = b.status === 'WON' ? `fm-w-${b.betId}` : `fm-r-${b.betId}`;
        const amount = b.payout > 0 ? b.payout : b.stake;
        if (amount <= 0) continue;
        this.creditOrQueue(
          b.betId,
          amount,
          `Fruit Manor ${b.status === 'WON' ? 'win' : 'refund'} ${b.roundId} (reconcile)`,
          key
        );
        this.recordHistory({
          historyId: randId('FM-H-'),
          roundId: b.roundId,
          fruitId: b.fruitId as FruitId,
          stake: b.stake,
          multiplier: b.multiplier,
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
    fruitId: FruitId,
    stake: number,
    availableBalance: number,
    idempotencyKey: string
  ): Promise<PlaceBetsResult> {
    const cached = this.idempotency.get(idempotencyKey);
    if (cached) return cached;

    const fail = (reason: string): PlaceBetsResult => {
      const res = { ok: false, reason };
      this.fire({ type: 'rejected', reason });
      return res;
    };

    const board = this.board;
    if (!board) return fail('Connecting to the shared board — try again in a moment.');
    if (this.paused) return fail('Connection lost — wait to reconnect.');
    if (board.phase !== 'OPEN') {
      return fail('Betting is closed for this round.');
    }
    const fruit = CFG.fruits.find((f) => f.fruitId === fruitId);
    if (!fruit) return fail('Unknown fruit selection.');
    if (!Number.isInteger(stake) || stake < CFG.minStake) {
      return fail(`Minimum stake is ${CFG.minStake} coins.`);
    }
    if (stake > CFG.maxStakePerBet) {
      return fail(`Maximum ${CFG.maxStakePerBet.toLocaleString('en-US')} coins per bet.`);
    }
    if (stake > availableBalance) return fail('Not enough Coins for this bet.');

    const betId = randId('FM-B-');
    // Optimistic: show the bet instantly — the atomic transaction settles in
    // the background and reconciles the server's round id + debit ref.
    const bet: FmBet = {
      betId,
      roundId: board.roundId,
      uid: this.uid,
      username: this.username,
      fruitId,
      stake,
      multiplier: fruit.multiplier,
      status: 'ACCEPTED',
      payout: 0,
      debitRef: '',
      acceptedAt: Date.now(),
    };
    const res: PlaceBetsResult = { ok: true, bet };
    this.idempotency.set(idempotencyKey, res);
    const optimisticRow = { ...bet, createdAt: bet.acceptedAt } as SharedBet;
    this.bets = [...this.bets.filter((b) => b.betId !== betId), optimisticRow];
    this.inflight.set(betId, optimisticRow);
    this.emit();
    this.fire({ type: 'betsAccepted', bets: [bet], total: stake });

    if (this.destroyed) return res;

    const abortBet = async (error: unknown, debitRef: string, roundId: string) => {
      if (debitRef) {
        // Debit succeeded but confirmation failed. The slip can never
        // resolve, so void/refund it server-side, then return the stake.
        await voidFruitManorBet(betId).catch(() => undefined);
        await refundFruitManorBet(betId).catch(() => false);
        this.creditOrQueue(
          betId,
          stake,
          `Fruit Manor refund ${roundId} (bet failed)`,
          `fm-r-${betId}`
        );
      } else {
        await voidFruitManorBet(betId).catch(() => undefined);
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

    // Reserve the slip immediately (Supabase rows don't contend), then run
    // only the wallet commit through the serial queue: parallel debits on one
    // wallet are what abort, not the intents.
    void (async () => {
      let intentRoundId = board.roundId;
      try {
        const intent = await createFruitManorBetIntent({
          betId,
          uid: this.uid,
          username: this.username,
          fruitId,
          stake,
          multiplier: fruit.multiplier,
          idempotencyKey,
        });
        intentRoundId = intent.roundId;
      } catch (error) {
        await abortBet(error, '', intentRoundId);
        return;
      }
      let debitRef = '';
      try {
        // 2) debit the Firebase wallet (coalesced with other taps)
        debitRef = await new Promise<string>((resolve, reject) =>
          this.enqueueDebit({
            stake,
            reason: `Fruit Manor bet ${intentRoundId} — ${fruit.label}`,
            key: idempotencyKey,
            resolve,
            reject,
          })
        );
        // 3) promote the slip to ACCEPTED
        await confirmFruitManorBet(betId, debitRef);
        this.inflight.delete(betId);
        this.bets = this.bets.map((b) =>
          b.betId === betId
            ? ({ ...b, roundId: intentRoundId, debitRef } as SharedBet)
            : b
        );
        this.emit();
      } catch (error) {
        await abortBet(error, debitRef, intentRoundId);
      }
    })();
    return res;
  }

  cancelBets(): { ok: boolean; refunded: number; reason?: string } {
    const board = this.board;
    if (!board || board.phase !== 'OPEN') {
      return { ok: false, refunded: 0, reason: 'Cancellation is only allowed while betting is open.' };
    }
    const accepted = this.myAcceptedBets().filter((b) => !this.inflight.has(b.betId));
    if (!accepted.length) return { ok: false, refunded: 0, reason: 'No accepted bets to cancel.' };
    const refunded = accepted.reduce((s, b) => s + b.stake, 0);
    accepted.forEach((b) => {
      const key = `fm-r-${b.betId}`;
      void (async () => {
        // Wallet credit only after the server actually refunded the slip;
        // if it already resolved, normal settlement takes over.
        const ok = await refundFruitManorBet(b.betId).catch(() => false);
        if (!ok || this.destroyed) return;
        this.creditOrQueue(b.betId, b.stake, `Fruit Manor refund ${b.roundId} (cancelled)`, key);
        this.recordHistory({
          historyId: randId('FM-H-'),
          roundId: b.roundId,
          fruitId: b.fruitId,
          stake: b.stake,
          multiplier: b.multiplier,
          outcome: 'REFUND',
          payout: b.stake,
          txRef: key,
          at: Date.now(),
        });
        this.emit();
      })();
    });
    this.fire({ type: 'betsCancelled', refunded });
    this.emit();
    return { ok: true, refunded };
  }

  destroy() {
    this.destroyed = true;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.boardUnsub?.();
    this.betsUnsub?.();
    this.persistLedger();
    this.listeners.clear();
    this.eventListeners.clear();
  }
}
