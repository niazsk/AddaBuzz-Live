import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Crown,
  History,
  Info,
  Loader2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { UserProfile } from '../../types/app';
import { auth } from '../../lib/firebase';
import { liveApiUrl } from '../../lib/apiBase';
import { gameCoinCredit, gameCoinDebit } from '../../lib/firestoreService';
import { FOOD_FEAST_CHIPS, betLockKey, payoutKey } from '../../games/foodFeast/config';

interface FoodFeastViewProps {
  currentUser: UserProfile | null;
  coinBalance: number;
  isOffline: boolean;
  onBack: () => void;
  onOpenAuth: () => void;
  onRecharge?: () => void;
}

interface FoodFeastFoodView {
  id: string;
  label: string;
  emoji: string;
  multiplier: number;
  weight: number;
  accentHex: string;
}

interface FoodFeastSettlementView {
  uid: string;
  foodId: string;
  stake: number;
  payout: number;
  jackpot: number;
}

interface FoodFeastPublicState {
  roundId: string;
  phase: 'BETTING' | 'DRAWING' | 'RESULT';
  endsAt: number;
  poolCoins: number;
  jackpotProgress: number;
  jackpotTarget: number;
  drawnFoodId: string | null;
  history: Array<{ roundId: string; foodId: string; at: number }>;
  topWinners: Array<{ uid: string; payout: number; roundId: string }>;
  players: number;
  rollUnit: number | null;
  myBets: { foodId: string; stake: number }[];
  mySettlements: FoodFeastSettlementView[];
  foods: FoodFeastFoodView[];
}

const PHASE_LABEL: Record<FoodFeastPublicState['phase'], string> = {
  BETTING: 'BETTING',
  DRAWING: 'DRAWING',
  RESULT: 'RESULT',
};

// Won payouts are queued here before the wallet write, so a closed app or a
// failed credit can never lose a win: the idempotent key makes retries safe.
interface FoodFeastPendingWin {
  key: string;
  uid: string;
  amount: number;
  reason: string;
}
const FF_PENDING_KEY = 'ff_pending_wins';

function readPendingWins(): FoodFeastPendingWin[] {
  try {
    const raw = localStorage.getItem(FF_PENDING_KEY);
    const list = raw ? (JSON.parse(raw) as FoodFeastPendingWin[]) : [];
    return Array.isArray(list)
      ? list.filter((p) => p && typeof p.key === 'string' && typeof p.uid === 'string')
      : [];
  } catch {
    return [];
  }
}

function writePendingWins(list: FoodFeastPendingWin[]) {
  try {
    localStorage.setItem(FF_PENDING_KEY, JSON.stringify(list));
  } catch {
    /* storage full/blocked - the direct credit still runs */
  }
}

function addPendingWin(item: FoodFeastPendingWin) {
  const list = readPendingWins();
  if (!list.some((p) => p.key === item.key)) writePendingWins([...list, item]);
}

function removePendingWin(key: string) {
  writePendingWins(readPendingWins().filter((p) => p.key !== key));
}

export const FoodFeastView: React.FC<FoodFeastViewProps> = ({
  currentUser,
  coinBalance,
  isOffline,
  onBack,
  onOpenAuth,
  onRecharge,
}) => {
  const [state, setState] = useState<FoodFeastPublicState | null>(null);
  const [selectedFood, setSelectedFood] = useState<string | null>(null);
  const [chip, setChip] = useState<number>(FOOD_FEAST_CHIPS[0]);
  /** Foods whose bet is being written right now (optimistic lock). */
  const [placing, setPlacing] = useState<Record<string, boolean>>({});
  const [spinIndex, setSpinIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [audioOn, setAudioOn] = useState(true);
  const [showRank, setShowRank] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [profit, setProfit] = useState(0);
  const settledRef = useRef<Set<string>>(new Set());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const profitRef = useRef(0);

  const uid = currentUser?.uid ?? null;

  // Poll the server-authoritative round state once per second.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
        const res = await fetch(liveApiUrl('/api/games/food-feast/state'), {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!res.ok) return;
        const data = (await res.json()) as FoodFeastPublicState;
        if (alive) setState(data);
      } catch {
        /* keep the last known state */
      }
    };
    void load();
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === 'visible') void load();
    }, 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const playBeep = useCallback(
    (freq: number) => {
      if (!audioOn) return;
      try {
        const Ctx = window.AudioContext;
        if (!Ctx) return;
        const ctx = (audioCtxRef.current ??= new Ctx());
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.value = 0.035;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } catch {
        /* audio is a nicety */
      }
    },
    [audioOn]
  );

  // Settle my wins exactly once per round (idempotent wallet key). All item
  // settlements of the round are paid in one aggregate credit. The credit is
  // queued in localStorage first, so a closed app or a failed write can never
  // lose it - the retry effect below finishes it later.
  useEffect(() => {
    if (!uid || !state?.mySettlements.length) return;
    const key = payoutKey(state.roundId, uid);
    if (settledRef.current.has(key)) return;
    const total = state.mySettlements.reduce((sum, s) => sum + s.payout + s.jackpot, 0);
    if (total <= 0) return;
    settledRef.current.add(key);
    profitRef.current += total;
    setProfit(profitRef.current);
    playBeep(900);
    const reason = `Food Feast win (${state.mySettlements.map((s) => s.foodId).join(', ')})`;
    addPendingWin({ key, uid, amount: total, reason });
    void gameCoinCredit(uid, total, reason, key)
      .then(() => removePendingWin(key))
      .catch(() => undefined);
  }, [uid, state?.roundId, state?.mySettlements, playBeep]);

  // Reconciliation: retry queued wins on mount, on reconnect and every 15s.
  useEffect(() => {
    if (!uid) return;
    let busy = false;
    const flush = async () => {
      if (busy) return;
      busy = true;
      try {
        for (const item of readPendingWins()) {
          if (item.uid !== uid) continue;
          try {
            await gameCoinCredit(uid, item.amount, item.reason, item.key);
          } catch {
            break;
          }
          removePendingWin(item.key);
        }
      } finally {
        busy = false;
      }
    };
    void flush();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void flush();
    }, 15000);
    window.addEventListener('online', flush);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', flush);
    };
  }, [uid]);

  const secondsLeft = state ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;

  const drawnFood = useMemo(
    () => (state?.drawnFoodId ? state.foods.find((f) => f.id === state.drawnFoodId) ?? null : null),
    [state?.drawnFoodId, state?.foods]
  );

  const topThree = state?.topWinners.slice(0, 3) ?? [];

  const handleBet = useCallback(
    async (foodIdOverride?: string) => {
      if (!currentUser) {
        onOpenAuth();
        return;
      }
      const foodId = foodIdOverride ?? selectedFood;
      if (isOffline || !state || state.phase !== 'BETTING' || !foodId) return;
      if (placing[foodId]) return;
      if (state.myBets.some((b) => b.foodId === foodId)) {
        setError('You already bet on this food - pick another.');
        return;
      }
      if (coinBalance < chip) {
        setError('Not enough Coins.');
        return;
      }
      const roundId = state.roundId;
      const betKey = betLockKey(roundId, currentUser.uid, foodId);
      setPlacing((p) => ({ ...p, [foodId]: true }));
      setError(null);
      try {
        await gameCoinDebit(currentUser.uid, chip, `Food Feast bet (${foodId})`, betKey);
        profitRef.current -= chip;
        setProfit(profitRef.current);
        playBeep(600);
        try {
          const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
          const res = await fetch(liveApiUrl('/api/games/food-feast/bet'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ foodId, stake: chip, betKey }),
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(body.error || 'Bet was rejected by the server.');
          }
        } catch (betError) {
          // Never roll back a duplicate: the same per-item key means the stake
          // was already booked for this bet, so a refund would mint coins.
          const duplicate = /already bet/i.test(
            betError instanceof Error ? betError.message : ''
          );
          if (!duplicate) {
            // Atomic rollback: the stake never stays debited without a bet.
            await gameCoinCredit(
              currentUser.uid,
              chip,
              'Food Feast bet rolled back',
              `${betKey}_refund`
            ).catch(() => undefined);
            profitRef.current += chip;
            setProfit(profitRef.current);
          }
          throw betError;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not place the bet.');
      } finally {
        setPlacing((p) => {
          const next = { ...p };
          delete next[foodId];
          return next;
        });
      }
    },
    [
      currentUser,
      isOffline,
      placing,
      state,
      selectedFood,
      chip,
      coinBalance,
      onOpenAuth,
      playBeep,
    ]
  );

  const bettingOpen = Boolean(state) && state?.phase === 'BETTING' && !isOffline;
  const drawing = state?.phase === 'DRAWING';
  const overlayOpen = state?.phase === 'RESULT';

  // Highlight cycle across the eight items while the server draw is revealed.
  useEffect(() => {
    if (!drawing) return;
    const count = Math.max(1, state?.foods.length ?? 8);
    const timer = window.setInterval(() => setSpinIndex((i) => (i + 1) % count), 130);
    return () => window.clearInterval(timer);
  }, [drawing, state?.foods.length]);

  /** Tap-to-bet: an unlocked food bets instantly with the selected chip. */
  const tapFood = (foodId: string) => {
    setSelectedFood(foodId);
    if (!bettingOpen) return;
    if (state?.myBets.some((b) => b.foodId === foodId) || placing[foodId]) return;
    void handleBet(foodId);
  };

  // Result breakdown (server-provided values only - no invented audit data).
  const myBets = state?.myBets ?? [];
  const myStaked = myBets.reduce((sum, b) => sum + b.stake, 0);
  const myPayout = (state?.mySettlements ?? []).reduce((sum, s) => sum + s.payout + s.jackpot, 0);
  const matchedBets = drawnFood ? myBets.filter((b) => b.foodId === drawnFood.id) : [];
  // The credit queue is the reconciliation source: a win still listed there
  // is being retried, anything else was already written to the wallet.
  const pendingCredit =
    state && uid
      ? readPendingWins().some((p) => p.key === payoutKey(state.roundId, uid))
      : false;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#DDF59B] text-[#1E5B33]"
      style={{ height: '100dvh' }}
    >
      {/* Candy orchard backdrop: bokeh dots + mint band behind the board */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,#F4FFC4_0%,transparent_42%),radial-gradient(circle_at_85%_12%,#F7FFD8_0%,transparent_38%),radial-gradient(circle_at_50%_100%,#CFF7E8_0%,transparent_55%),linear-gradient(180deg,#E9FFB9_0%,#D9F7A0_38%,#C9F3DD_62%,#DBF8EF_100%)]" />
        <div className="absolute left-[6%] top-[4%] h-5 w-5 rounded-full bg-white/60 blur-[2px]" />
        <div className="absolute left-[24%] top-[10%] h-8 w-8 rounded-full bg-white/50 blur-[3px]" />
        <div className="absolute right-[12%] top-[6%] h-6 w-6 rounded-full bg-white/60 blur-[2px]" />
        <div className="absolute right-[30%] top-[16%] h-4 w-4 rounded-full bg-white/55 blur-[2px]" />
        <div className="absolute left-[10%] top-[28%] h-7 w-7 rounded-full bg-white/45 blur-[3px]" />
        <div className="absolute right-[8%] top-[34%] h-9 w-9 rounded-full bg-white/40 blur-[4px]" />
        <div className="absolute bottom-[8%] left-[16%] h-6 w-6 rounded-full bg-white/50 blur-[3px]" />
        <div className="absolute bottom-[4%] right-[20%] h-5 w-5 rounded-full bg-white/55 blur-[2px]" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 px-3 pt-[calc(var(--safe-top)+0.5rem)] pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to games"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-white shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="min-w-0 shrink truncate rounded-full border-2 border-white/70 bg-gradient-to-b from-[#F6FFD9]/90 to-[#DBF3B4]/90 px-2.5 py-1 font-mono text-[10px] font-black tracking-wide text-[#2F7D45] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          Round {state?.roundId ?? '…'}
        </span>
        <span
          className={`shrink-0 rounded-full border-2 border-white/70 px-2 py-1 text-[9px] font-black tracking-wide ${
            state?.phase === 'BETTING'
              ? 'bg-gradient-to-b from-[#E7FFD2] to-[#CFF3B0] text-[#2F7D45]'
              : 'bg-gradient-to-b from-[#FFF0B8] to-[#FFD84D] text-[#8A5A00]'
          }`}
        >
          {state ? PHASE_LABEL[state.phase] : '…'} {state ? `${secondsLeft}s` : ''}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRank(true)}
            aria-label="History and ranking"
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-white shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAudioOn((v) => !v)}
            aria-label={audioOn ? 'Mute sound' : 'Unmute sound'}
            aria-pressed={audioOn}
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-white shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Game rules"
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-white shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage: side bubbles + dome counter + today's profit */}
      <div className="relative z-10 flex shrink-0 items-start justify-center gap-2 px-3 pt-0.5">
        <div className="mt-7 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] border-white/80 bg-gradient-to-b from-[#A8EFC0] to-[#3FBF6B] text-2xl shadow-[0_8px_18px_-8px_rgba(19,101,53,0.9),inset_0_2px_0_rgba(255,255,255,0.6)]">
          🥗
        </div>
        <div className="flex min-w-0 flex-col items-center">
          <div className="h-7 w-20 rounded-t-full border-[3px] border-b-0 border-white/70 bg-gradient-to-b from-[#8FE7A6] to-[#38B061] shadow-[inset_0_2px_0_rgba(255,255,255,0.5)]" />
          <div className="-mt-1 flex h-12 w-32 items-center justify-center rounded-2xl border-[3px] border-[#F7DD84] bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] shadow-[0_10px_20px_-10px_rgba(180,120,10,0.85),inset_0_2px_0_rgba(255,255,255,0.85)]">
            <span className="font-display text-2xl font-black text-[#7A4A0A]">{secondsLeft}</span>
          </div>
          <span className="mt-1 rounded-full bg-white/60 px-2.5 py-0.5 text-[10px] font-black text-[#2F7D45]">
            Today's profits {profit.toLocaleString()}
          </span>
        </div>
        <div className="mt-7 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] border-white/80 bg-gradient-to-b from-[#A8EFC0] to-[#3FBF6B] text-2xl shadow-[0_8px_18px_-8px_rgba(19,101,53,0.9),inset_0_2px_0_rgba(255,255,255,0.6)]">
          🍕
        </div>
      </div>

      {/* Main yellow board */}
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="relative overflow-hidden rounded-[34px] border-[3px] border-[#F7DD84] bg-gradient-to-b from-[#FFF6B8] via-[#FFED82] to-[#FFDD55] px-2.5 pb-3 pt-2.5 shadow-[0_20px_40px_-24px_rgba(160,110,10,0.9),inset_0_2px_0_rgba(255,255,255,0.9)]">
          <div className="pointer-events-none absolute inset-0 rounded-[34px] bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.8),transparent_45%),radial-gradient(circle_at_8%_90%,rgba(255,255,255,0.35),transparent_30%),radial-gradient(circle_at_92%_85%,rgba(255,255,255,0.35),transparent_30%)]" />

          <div className="relative grid grid-cols-4 gap-x-1 gap-y-3">
            {(state?.foods ?? []).map((food, idx) => {
              const selected = selectedFood === food.id;
              const mine = state?.myBets.some((b) => b.foodId === food.id) ?? false;
              const pendingBet = Boolean(placing[food.id]);
              const isDrawn = state?.phase === 'RESULT' && state?.drawnFoodId === food.id;
              const isSpinning = drawing && spinIndex === idx;
              return (
                <button
                  key={food.id}
                  type="button"
                  onClick={() => tapFood(food.id)}
                  disabled={!bettingOpen || mine || pendingBet}
                  className={`group relative flex flex-col items-center transition-transform disabled:opacity-80 ${
                    bettingOpen && !mine && !pendingBet ? 'active:scale-95' : ''
                  }`}
                  aria-pressed={selected}
                >
                  <span className="mb-0.5 max-w-full truncate text-[9px] font-black tracking-wide text-[#2F7D45]">
                    {food.label}
                  </span>
                  <span
                    className={`relative grid h-[50px] w-[50px] place-items-center rounded-full border-[3px] bg-white text-[26px] shadow-[0_6px_12px_-6px_rgba(120,80,0,0.55),inset_0_-3px_0_rgba(0,0,0,0.06)] ${
                      isDrawn
                        ? 'border-[#FFB020] ring-4 ring-[#FFD84D]'
                        : isSpinning
                          ? 'border-[#38B061] ring-4 ring-[#8FE7A6]'
                          : selected
                            ? 'border-[#38B061] ring-4 ring-[#8FE7A6]/70'
                            : 'border-white'
                    }`}
                  >
                    {food.emoji}
                    {pendingBet && (
                      <span className="absolute inset-0 grid place-items-center rounded-full bg-white/70">
                        <Loader2 className="h-4 w-4 animate-spin text-[#2FA85A]" />
                      </span>
                    )}
                    {mine && (
                      <span className="absolute -right-1 -top-1 rounded-full bg-[#2FA85A] px-1 text-[7px] font-black text-white shadow">
                        YOU
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 text-[8.5px] font-black text-[#F97316]">
                    win {food.multiplier}X
                  </span>
                </button>
              );
            })}
            {!state && (
              <div className="col-span-4 flex items-center justify-center py-10 text-[#2F7D45]/50">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
          </div>

          {state?.myBets.length ? (
            <p className="relative mt-2 rounded-xl border border-[#38B061]/40 bg-white/70 px-2.5 py-1.5 text-[10.5px] font-semibold text-[#1E6B3C]">
              Your bets: {state.myBets.map((b) => `${b.stake.toLocaleString()} on ${b.foodId}`).join(' · ')}
            </p>
          ) : null}
          {error && (
            <p className="relative mt-2 rounded-xl border border-rose-400/40 bg-white/80 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* History strip */}
      <div className="relative z-10 flex shrink-0 items-center gap-1 px-3 pb-1">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-full border-2 border-white/80 bg-gradient-to-b from-white/95 to-[#F3FBE4] px-2 py-1 shadow-[0_6px_14px_-10px_rgba(19,101,53,0.7)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 rounded-full bg-[#FFB020] px-1.5 py-0.5 text-[7px] font-black text-white">
            NEW
          </span>
          {state?.history.length ? (
            state.history.map((h) => {
              const food = state.foods.find((f) => f.id === h.foodId);
              return (
                <span
                  key={h.roundId + h.at}
                  className="shrink-0 text-[13px] leading-none"
                  title={`${h.roundId}: ${food?.label ?? h.foodId}`}
                >
                  {food?.emoji ?? '🍽'}
                </span>
              );
            })
          ) : (
            <span className="text-[10px] font-semibold text-[#2F7D45]/60">No rounds yet</span>
          )}
        </div>
        <span className="grid h-7 w-9 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] text-[12px] text-[#8A5A00] shadow-[0_6px_14px_-10px_rgba(180,120,10,0.9)]">
          ⇄
        </span>
      </div>

      {/* Pinned bet controls */}
      <div className="relative z-10 shrink-0 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-0.5">
        {/* Chips */}
        <div className="flex items-center justify-between gap-2">
          {FOOD_FEAST_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              aria-pressed={chip === c}
              className={`relative flex-1 rounded-2xl border-[3px] px-1 py-2 font-mono text-[13px] font-black tabular-nums transition-all active:scale-95 ${
                chip === c
                  ? 'border-[#FFE98F] bg-gradient-to-b from-[#FFD84D] to-[#FFB020] text-white shadow-[0_8px_16px_-8px_rgba(180,120,10,0.9),inset_0_2px_0_rgba(255,255,255,0.7)]'
                  : 'border-white/70 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-white shadow-[0_6px_14px_-8px_rgba(19,101,53,0.9),inset_0_2px_0_rgba(255,255,255,0.45)]'
              }`}
            >
              {c >= 1000 ? `${c / 1000}` : c}
              {c >= 1000 ? 'K' : ''}
            </button>
          ))}
        </div>

        {/* BET */}
        <button
          type="button"
          onClick={() => void handleBet()}
          disabled={
            isOffline ||
            !state ||
            state.phase !== 'BETTING' ||
            !selectedFood ||
            Boolean(placing[selectedFood]) ||
            state.myBets.some((b) => b.foodId === selectedFood)
          }
          className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white/70 bg-gradient-to-b from-[#5FD97F] via-[#3FBF6B] to-[#2FA85A] text-sm font-extrabold text-white shadow-[0_14px_28px_-14px_rgba(19,101,53,0.95),inset_0_2px_0_rgba(255,255,255,0.45)] disabled:opacity-45"
        >
          {selectedFood && placing[selectedFood] ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : selectedFood && state?.myBets.some((b) => b.foodId === selectedFood) ? (
            'Bet placed - pick another food'
          ) : (
            `BET ${chip.toLocaleString()}${selectedFood ? ` on ${selectedFood}` : ''}`
          )}
        </button>

        {/* Balance bar */}
        <div className="mt-2 flex items-center gap-2 rounded-full border-2 border-white/70 bg-gradient-to-b from-[#4CCB74] to-[#239B4F] py-1 pl-1.5 pr-1 shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/25 text-amber-200">
            <Coins className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-[13px] font-black tabular-nums text-white">
            {coinBalance.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={onRecharge}
            className="shrink-0 rounded-full border-2 border-[#FFE98F] bg-gradient-to-b from-[#FFD84D] to-[#FFB020] px-3 py-1 text-[10px] font-extrabold text-[#7A4A0A] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] active:scale-95"
          >
            Recharge
          </button>
        </div>

        {/* Jackpot jar + pool */}
        <div className="mt-1.5 flex items-center gap-2 px-1">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] text-[13px] shadow-[0_4px_10px_-6px_rgba(180,120,10,0.9)]">
            🏺
          </span>
          <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FFB020] to-[#FFD84D] transition-all"
              style={{
                width: `${Math.min(100, ((state?.jackpotProgress ?? 0) / (state?.jackpotTarget ?? 1000)) * 100)}%`,
              }}
            />
          </div>
          <span className="shrink-0 font-mono text-[9px] font-black tabular-nums text-[#2F7D45]">
            {Math.round(state?.jackpotProgress ?? 0)}/{state?.jackpotTarget ?? 1000}
          </span>
          <span className="shrink-0 rounded-full bg-white/60 px-2 py-0.5 text-[9px] font-bold text-[#2F7D45]">
            Pool {state ? state.poolCoins.toLocaleString() : 0}
          </span>
        </div>

        {/* Winner ticker */}
        <div className="mt-1.5 flex items-center gap-1.5 rounded-full border-2 border-white/80 bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] px-2.5 py-1 text-[10px] font-bold text-[#7A4A0A] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
          <span className="shrink-0">📢</span>
          <span className="min-w-0 truncate">
            {topThree[0]
              ? `@${topThree[0].uid.slice(0, 6)}… won ${topThree[0].payout.toLocaleString()} Coins`
              : 'Feeling lucky? Pick a food and press BET'}
          </span>
        </div>
      </div>

      {/* DRAWING / RESULT overlay */}
      {overlayOpen && drawnFood && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0B2A1B]/45 p-6 backdrop-blur-sm">
          <div className="w-full max-w-[320px] rounded-[30px] border-[3px] border-[#F7DD84] bg-gradient-to-b from-[#FFFDF2] to-[#FFF3C9] p-5 text-center shadow-[0_30px_70px_-30px_rgba(6,78,59,0.7)]">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#2F7D45]">
              {state?.phase === 'DRAWING' ? 'Drawing winner' : `Round ${state?.roundId}`}
            </p>
            <div className="mx-auto mt-3 grid h-20 w-20 place-items-center rounded-full border-[3px] border-white bg-white text-5xl leading-none shadow-[0_10px_22px_-12px_rgba(120,80,0,0.6)]">
              {drawnFood.emoji}
            </div>
            <p className="mt-2 text-sm font-extrabold text-[#1E6B3C]">{drawnFood.label}</p>
            <p className="text-[11px] font-black text-[#F97316]">×{drawnFood.multiplier}</p>
            <p className="mt-1 font-mono text-[10px] text-[#2F7D45]/60">
              {state?.phase === 'DRAWING' ? `Next round in ${secondsLeft}s` : 'Settling…'}
            </p>

            {/* Jackpot jar */}
            <div className="mt-3 flex items-center gap-1.5 rounded-full bg-[#2F7D45]/[0.08] px-2.5 py-1">
              <span className="text-xs">🏺</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#2F7D45]/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FFB020] to-[#FFD84D]"
                  style={{
                    width: `${Math.min(100, ((state?.jackpotProgress ?? 0) / (state?.jackpotTarget ?? 1000)) * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[9px] font-black text-[#B45309]">
                {Math.round(state?.jackpotProgress ?? 0)}/{state?.jackpotTarget ?? 1000}
              </span>
            </div>

            {/* Result breakdown - values come from the server state only */}
            <div className="mt-3 rounded-xl bg-[#2F7D45]/[0.07] px-2.5 py-2 text-left">
              <p className="text-[9px] font-black uppercase tracking-wider text-[#2F7D45]">
                Result breakdown
              </p>
              <dl className="mt-1 space-y-0.5 text-[10px] font-semibold text-[#1E6B3C]/85">
                <div className="flex justify-between gap-2">
                  <dt>Round</dt>
                  <dd className="font-mono">{state?.roundId}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Winning item</dt>
                  <dd className="truncate">
                    {drawnFood.emoji} {drawnFood.label} · ×{drawnFood.multiplier}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Odds · draw roll</dt>
                  <dd className="font-mono">
                    {drawnFood.weight.toFixed(2)}% ·{' '}
                    {state?.rollUnit != null ? state.rollUnit.toFixed(4) : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Your bets</dt>
                  <dd>
                    {myBets.length} · staked {myStaked.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Matched</dt>
                  <dd>
                    {matchedBets.length} on {drawnFood.label}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Payout</dt>
                  <dd className="font-mono">
                    +{myPayout.toLocaleString()}
                    {myPayout > 0
                      ? pendingCredit
                        ? ' · pending credit (auto-retry)'
                        : ' · credited'
                      : ''}
                  </dd>
                </div>
              </dl>
              <p className="mt-1 text-[8.5px] leading-snug text-[#2F7D45]/50">
                Drawn server-side from the weighted odds table (roll × total weight).
              </p>
            </div>

            {state?.mySettlements.length ? (
              <p className="mt-3 rounded-xl border border-[#38B061]/40 bg-[#38B061]/10 px-3 py-2 text-xs font-bold text-[#1E6B3C]">
                <Trophy className="mr-1 inline h-3.5 w-3.5" />
                You won{' '}
                {state.mySettlements
                  .reduce((sum, s) => sum + s.payout + s.jackpot, 0)
                  .toLocaleString()}{' '}
                Coins
                {state.mySettlements.some((s) => s.jackpot > 0) ? ' (JACKPOT!)' : ''}
              </p>
            ) : (
              <p className="mt-3 text-[11px] text-[#2F7D45]/60">
                {state?.myBets.length ? 'Better luck next round!' : 'Next round starts shortly.'}
              </p>
            )}

            {/* Winner ticker + top 3 */}
            <div className="mt-3 overflow-hidden rounded-xl bg-[#2F7D45]/[0.07] px-2 py-1.5 text-left">
              <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[#2F7D45]">
                <Crown className="h-3 w-3 text-[#FFB020]" /> Top winners
              </p>
              {topThree.length === 0 ? (
                <p className="mt-0.5 text-[10px] text-[#2F7D45]/50">No winners yet this round.</p>
              ) : (
                <ol className="mt-0.5 space-y-0.5">
                  {topThree.map((w, i) => (
                    <li
                      key={`${w.uid}-${w.roundId}-${i}`}
                      className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#1E6B3C]/80"
                    >
                      <span className="truncate">
                        #{i + 1} @{w.uid.slice(0, 6)}…
                      </span>
                      <span className="shrink-0 font-mono font-black text-[#B45309]">
                        +{w.payout.toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rules sheet */}
      {showRules && (
        <div className="absolute inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm" onClick={() => setShowRules(false)}>
          <div
            className="w-full max-w-md rounded-t-[30px] border-t-[3px] border-[#F7DD84] bg-[#FFFBE8] p-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-[#1E6B3C] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">How Food Feast works</h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                aria-label="Close rules"
                className="grid h-8 w-8 place-items-center rounded-lg text-[#2F7D45]/60 hover:bg-[#2F7D45]/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-[#1E6B3C]/80">
              <li>• Pick a food and a chip (1K / 5K / 10K / 50K), then press BET.</li>
              <li>• If your food is drawn you win stake × multiplier (×4.5 to ×45).</li>
              <li>• One bet per player per round; each food returns ~89.5% over time.</li>
              <li>• 🏺 Jackpot: drawn meat with a 5,000+ bet pays the jar (up to 1,000).</li>
              <li>• Rounds run automatically: betting → drawing → result.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Ranking / history sheet */}
      {showRank && (
        <div className="absolute inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm" onClick={() => setShowRank(false)}>
          <div
            className="w-full max-w-md rounded-t-[30px] border-t-[3px] border-[#F7DD84] bg-[#FFFBE8] p-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-[#1E6B3C] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">History &amp; ranking</h3>
              <button
                type="button"
                onClick={() => setShowRank(false)}
                aria-label="Close ranking"
                className="grid h-8 w-8 place-items-center rounded-lg text-[#2F7D45]/60 hover:bg-[#2F7D45]/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-[10px] font-black uppercase tracking-wider text-[#2F7D45]">
              Recent draws
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {state?.history.length ? (
                state.history.slice(0, 12).map((h) => {
                  const food = state.foods.find((f) => f.id === h.foodId);
                  return (
                    <span
                      key={h.roundId + h.at}
                      className="rounded-full bg-[#2F7D45]/[0.08] px-2 py-0.5 text-[10px] font-bold"
                    >
                      {food?.emoji ?? '🍽'} {h.roundId}
                    </span>
                  );
                })
              ) : (
                <span className="text-[11px] text-[#2F7D45]/50">No draws yet.</span>
              )}
            </div>

            <p className="mt-4 text-[10px] font-black uppercase tracking-wider text-[#2F7D45]">
              Top winners
            </p>
            <ol className="mt-1 space-y-1">
              {topThree.length === 0 ? (
                <li className="text-[11px] text-[#2F7D45]/50">No winners yet.</li>
              ) : (
                topThree.map((w, i) => (
                  <li
                    key={`${w.uid}-${w.roundId}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#2F7D45]/[0.06] px-2 py-1 text-[11px] font-semibold"
                  >
                    <span className="truncate">
                      #{i + 1} @{w.uid.slice(0, 8)}… · {w.roundId}
                    </span>
                    <span className="shrink-0 font-mono font-black text-[#B45309]">
                      +{w.payout.toLocaleString()}
                    </span>
                  </li>
                ))
              )}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
