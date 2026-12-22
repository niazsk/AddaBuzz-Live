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
  myBet: { foodId: string; stake: number } | null;
  mySettlement: FoodFeastSettlementView | null;
  foods: FoodFeastFoodView[];
}

const PHASE_LABEL: Record<FoodFeastPublicState['phase'], string> = {
  BETTING: 'BETTING',
  DRAWING: 'DRAWING',
  RESULT: 'RESULT',
};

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
  const [busy, setBusy] = useState(false);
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

  // Settle my win exactly once per round (idempotent wallet key).
  useEffect(() => {
    if (!uid || !state?.mySettlement) return;
    const key = payoutKey(state.roundId, uid);
    if (settledRef.current.has(key)) return;
    const total = state.mySettlement.payout + state.mySettlement.jackpot;
    if (total <= 0) return;
    settledRef.current.add(key);
    profitRef.current += total;
    setProfit(profitRef.current);
    playBeep(900);
    void gameCoinCredit(uid, total, `Food Feast win (${state.mySettlement.foodId})`, key).catch(
      () => {
        settledRef.current.delete(key);
        profitRef.current -= total;
        setProfit(profitRef.current);
      }
    );
  }, [uid, state?.roundId, state?.mySettlement, playBeep]);

  const secondsLeft = state ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;

  const drawnFood = useMemo(
    () => (state?.drawnFoodId ? state.foods.find((f) => f.id === state.drawnFoodId) ?? null : null),
    [state?.drawnFoodId, state?.foods]
  );

  const topThree = state?.topWinners.slice(0, 3) ?? [];

  const handleBet = useCallback(async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (isOffline || busy || !state || state.phase !== 'BETTING' || !selectedFood) return;
    if (state.myBet) {
      setError('You already bet in this round.');
      return;
    }
    if (coinBalance < chip) {
      setError('Not enough Coins.');
      return;
    }
    const roundId = state.roundId;
    const betKey = betLockKey(roundId, currentUser.uid);
    setBusy(true);
    setError(null);
    try {
      await gameCoinDebit(currentUser.uid, chip, `Food Feast bet (${selectedFood})`, betKey);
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
          body: JSON.stringify({ foodId: selectedFood, stake: chip, betKey }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || 'Bet was rejected by the server.');
        }
      } catch (betError) {
        // Atomic rollback: the stake never stays debited without a bet.
        await gameCoinCredit(
          currentUser.uid,
          chip,
          'Food Feast bet rolled back',
          `${betKey}_refund`
        ).catch(() => undefined);
        profitRef.current += chip;
        setProfit(profitRef.current);
        throw betError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the bet.');
    } finally {
      setBusy(false);
    }
  }, [
    currentUser,
    isOffline,
    busy,
    state,
    selectedFood,
    chip,
    coinBalance,
    onOpenAuth,
    playBeep,
  ]);

  const bettingOpen = Boolean(state) && state?.phase === 'BETTING' && !isOffline;
  const overlayOpen = state?.phase === 'DRAWING' || state?.phase === 'RESULT';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[linear-gradient(180deg,#F2FBEC_0%,#E7F6DF_42%,#FFF7E6_100%)] text-[#123524]"
      style={{ height: '100dvh' }}
    >
      {/* Soft pastel glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-1/2 h-64 w-[420px] -translate-x-1/2 rounded-full bg-emerald-300/35 blur-3xl" />
        <div className="absolute -right-20 top-40 h-56 w-56 rounded-full bg-lime-200/45 blur-3xl" />
        <div className="absolute -left-20 top-64 h-56 w-56 rounded-full bg-amber-100/60 blur-3xl" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 px-3 pt-[calc(var(--safe-top)+0.5rem)] pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to games"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-emerald-900/10 bg-white/70 text-emerald-900 shadow-[0_6px_16px_-10px_rgba(16,98,60,0.5)] backdrop-blur"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="shrink-0 rounded-full border border-emerald-900/10 bg-white/70 px-2.5 py-1 font-mono text-[10px] font-black text-emerald-900 backdrop-blur">
          {state?.roundId ?? 'FF-…'}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-black tracking-wide ${
            state?.phase === 'BETTING'
              ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-600/25'
              : 'bg-amber-400/25 text-amber-900 ring-1 ring-amber-500/30'
          }`}
        >
          {state ? PHASE_LABEL[state.phase] : '…'} {state ? `${secondsLeft}s` : ''}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRank(true)}
            aria-label="History and ranking"
            className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-900/10 bg-white/70 text-emerald-900 backdrop-blur"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAudioOn((v) => !v)}
            aria-label={audioOn ? 'Mute sound' : 'Unmute sound'}
            aria-pressed={audioOn}
            className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-900/10 bg-white/70 text-emerald-900 backdrop-blur"
          >
            {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Game rules"
            className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-900/10 bg-white/70 text-emerald-900 backdrop-blur"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Jackpot jar + today's profit */}
      <div className="relative z-10 flex shrink-0 items-center gap-2 px-3 py-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-emerald-900/10 bg-white/70 px-2.5 py-1 backdrop-blur">
          <span className="text-xs">🏺</span>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-emerald-900/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 transition-all"
              style={{
                width: `${Math.min(100, ((state?.jackpotProgress ?? 0) / (state?.jackpotTarget ?? 1000)) * 100)}%`,
              }}
            />
          </div>
          <span className="shrink-0 font-mono text-[9px] font-black tabular-nums text-amber-700">
            {Math.round(state?.jackpotProgress ?? 0)}/{state?.jackpotTarget ?? 1000}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-black tabular-nums ring-1 backdrop-blur ${
            profit >= 0
              ? 'bg-emerald-500/15 text-emerald-800 ring-emerald-600/25'
              : 'bg-rose-500/10 text-rose-700 ring-rose-500/25'
          }`}
        >
          {profit >= 0 ? '+' : ''}
          {profit.toLocaleString()} today
        </span>
      </div>

      {/* Balance / recharge */}
      <div className="relative z-10 flex shrink-0 items-center gap-2 px-3 py-1">
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-900/10 bg-white/70 px-2.5 py-1 text-[11px] font-bold text-amber-700 backdrop-blur">
          <Coins className="h-3 w-3" />
          <span className="font-mono tabular-nums">{coinBalance.toLocaleString()}</span>
        </span>
        <button
          type="button"
          onClick={onRecharge}
          className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1 text-[10px] font-extrabold text-white shadow-[0_8px_20px_-12px_rgba(16,185,129,0.9)]"
        >
          Recharge
        </button>
        <span className="ml-auto rounded-full bg-white/60 px-2.5 py-1 text-[10px] font-semibold text-emerald-900/70 backdrop-blur">
          Pool {state ? state.poolCoins.toLocaleString() : 0}
        </span>
      </div>

      {/* History strip */}
      <div className="relative z-10 flex shrink-0 items-center gap-1 overflow-x-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {state?.history.length ? (
          state.history.map((h) => {
            const food = state.foods.find((f) => f.id === h.foodId);
            return (
              <span
                key={h.roundId + h.at}
                className="shrink-0 rounded-full border border-emerald-900/10 bg-white/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900 backdrop-blur"
                title={`${h.roundId}: ${food?.label ?? h.foodId}`}
              >
                {food?.emoji ?? '🍽'} ×{food?.multiplier ?? ''}
              </span>
            );
          })
        ) : (
          <span className="text-[10px] text-emerald-900/50">No rounds yet</span>
        )}
      </div>

      {/* Board */}
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {/* Salad / Pizza side badges */}
        <div className="pointer-events-none absolute right-2 top-1 flex flex-col gap-1.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-900/10 bg-white/70 text-base shadow-sm backdrop-blur">
            🥗
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-900/10 bg-white/70 text-base shadow-sm backdrop-blur">
            🍕
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(state?.foods ?? []).map((food) => {
            const selected = selectedFood === food.id;
            const mine = state?.myBet?.foodId === food.id;
            const isDrawn = state?.phase !== 'BETTING' && state?.drawnFoodId === food.id;
            return (
              <button
                key={food.id}
                type="button"
                onClick={() => setSelectedFood(food.id)}
                disabled={!bettingOpen || Boolean(state?.myBet)}
                className={`relative flex flex-col items-center rounded-2xl border px-1 py-2.5 transition-all disabled:opacity-80 ${
                  isDrawn
                    ? 'border-amber-400 bg-amber-100 shadow-[0_10px_26px_-12px_rgba(245,158,11,0.8)]'
                    : selected
                      ? 'border-emerald-500 bg-white shadow-[0_10px_26px_-14px_rgba(16,185,129,0.8)]'
                      : 'border-emerald-900/10 bg-white/60 backdrop-blur'
                }`}
                aria-pressed={selected}
              >
                <span className="text-2xl leading-none drop-shadow-sm">{food.emoji}</span>
                <span className="mt-1 text-[9px] font-bold text-emerald-900/80">{food.label}</span>
                <span
                  className="text-[9px] font-black tabular-nums"
                  style={{ color: food.accentHex }}
                >
                  ×{food.multiplier}
                </span>
                {mine && (
                  <span className="absolute -top-1 right-1 rounded-full bg-emerald-500 px-1 text-[7px] font-black text-white">
                    YOU
                  </span>
                )}
              </button>
            );
          })}
          {!state && (
            <div className="col-span-4 flex items-center justify-center py-10 text-emerald-900/40">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
        </div>

        {state?.myBet && (
          <p className="mt-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-emerald-800">
            Your bet: {state.myBet.stake.toLocaleString()} Coins on {state.myBet.foodId} this round.
          </p>
        )}
        {error && (
          <p className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-700">
            {error}
          </p>
        )}
      </div>

      {/* Pinned bet controls */}
      <div className="relative z-10 shrink-0 border-t border-emerald-900/10 bg-white/75 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-1.5">
          {FOOD_FEAST_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              aria-pressed={chip === c}
              className={`flex-1 rounded-full px-1 py-1.5 font-mono text-[10px] font-black tabular-nums transition-all ${
                chip === c
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white ring-2 ring-emerald-300/60'
                  : 'border border-emerald-900/10 bg-white text-emerald-900/70'
              }`}
            >
              {c >= 1000 ? `${c / 1000}K` : c}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleBet()}
          disabled={
            busy ||
            isOffline ||
            !state ||
            state.phase !== 'BETTING' ||
            Boolean(state?.myBet)
          }
          className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-sm font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(16,185,129,0.9)] disabled:opacity-45"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : state?.myBet ? (
            'Bet placed - next round in a moment'
          ) : (
            `BET ${chip.toLocaleString()}${selectedFood ? ` on ${selectedFood}` : ''}`
          )}
        </button>
      </div>

      {/* DRAWING / RESULT overlay */}
      {overlayOpen && drawnFood && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0B2A1B]/55 p-6 backdrop-blur-sm">
          <div className="w-full max-w-[320px] rounded-3xl border border-white/50 bg-white/90 p-5 text-center shadow-[0_30px_70px_-30px_rgba(6,78,59,0.7)] backdrop-blur-xl">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-700">
              {state?.phase === 'DRAWING' ? 'Drawing winner' : `Round ${state?.roundId}`}
            </p>
            <div className="mt-3 text-6xl leading-none">{drawnFood.emoji}</div>
            <p className="mt-2 text-sm font-extrabold text-emerald-950">{drawnFood.label}</p>
            <p className="text-[11px] font-black" style={{ color: drawnFood.accentHex }}>
              ×{drawnFood.multiplier}
            </p>
            <p className="mt-1 font-mono text-[10px] text-emerald-900/60">
              {state?.phase === 'DRAWING' ? `Next round in ${secondsLeft}s` : 'Settling…'}
            </p>

            {/* Jackpot jar */}
            <div className="mt-3 flex items-center gap-1.5 rounded-full bg-emerald-950/[0.06] px-2.5 py-1">
              <span className="text-xs">🏺</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-950/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-500"
                  style={{
                    width: `${Math.min(100, ((state?.jackpotProgress ?? 0) / (state?.jackpotTarget ?? 1000)) * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[9px] font-black text-amber-700">
                {Math.round(state?.jackpotProgress ?? 0)}/{state?.jackpotTarget ?? 1000}
              </span>
            </div>

            {state?.mySettlement ? (
              <p className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-800">
                <Trophy className="mr-1 inline h-3.5 w-3.5" />
                You won {(state.mySettlement.payout + state.mySettlement.jackpot).toLocaleString()} Coins
                {state.mySettlement.jackpot > 0 ? ' (JACKPOT!)' : ''}
              </p>
            ) : (
              <p className="mt-3 text-[11px] text-emerald-900/60">
                {state?.myBet ? 'Better luck next round!' : 'Next round starts shortly.'}
              </p>
            )}

            {/* Winner ticker + top 3 */}
            <div className="mt-3 overflow-hidden rounded-xl bg-emerald-950/[0.05] px-2 py-1.5">
              <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-emerald-800">
                <Crown className="h-3 w-3 text-amber-500" /> Top winners
              </p>
              {topThree.length === 0 ? (
                <p className="mt-0.5 text-[10px] text-emerald-900/50">No winners yet this round.</p>
              ) : (
                <ol className="mt-0.5 space-y-0.5">
                  {topThree.map((w, i) => (
                    <li
                      key={`${w.uid}-${w.roundId}-${i}`}
                      className="flex items-center justify-between gap-2 text-[10px] font-semibold text-emerald-900/80"
                    >
                      <span className="truncate">
                        #{i + 1} @{w.uid.slice(0, 6)}…
                      </span>
                      <span className="shrink-0 font-mono font-black text-amber-700">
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
            className="w-full max-w-md rounded-t-3xl bg-[#FBFEF8] p-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-emerald-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">How Food Feast works</h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                aria-label="Close rules"
                className="grid h-8 w-8 place-items-center rounded-lg text-emerald-900/60 hover:bg-emerald-900/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-emerald-900/80">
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
            className="w-full max-w-md rounded-t-3xl bg-[#FBFEF8] p-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-emerald-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">History &amp; ranking</h3>
              <button
                type="button"
                onClick={() => setShowRank(false)}
                aria-label="Close ranking"
                className="grid h-8 w-8 place-items-center rounded-lg text-emerald-900/60 hover:bg-emerald-900/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-[10px] font-black uppercase tracking-wider text-emerald-800">
              Recent draws
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {state?.history.length ? (
                state.history.slice(0, 12).map((h) => {
                  const food = state.foods.find((f) => f.id === h.foodId);
                  return (
                    <span
                      key={h.roundId + h.at}
                      className="rounded-full bg-emerald-950/[0.06] px-2 py-0.5 text-[10px] font-bold"
                    >
                      {food?.emoji ?? '🍽'} {h.roundId}
                    </span>
                  );
                })
              ) : (
                <span className="text-[11px] text-emerald-900/50">No draws yet.</span>
              )}
            </div>

            <p className="mt-4 text-[10px] font-black uppercase tracking-wider text-emerald-800">
              Top winners
            </p>
            <ol className="mt-1 space-y-1">
              {topThree.length === 0 ? (
                <li className="text-[11px] text-emerald-900/50">No winners yet.</li>
              ) : (
                topThree.map((w, i) => (
                  <li
                    key={`${w.uid}-${w.roundId}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-emerald-950/[0.04] px-2 py-1 text-[11px] font-semibold"
                  >
                    <span className="truncate">
                      #{i + 1} @{w.uid.slice(0, 8)}… · {w.roundId}
                    </span>
                    <span className="shrink-0 font-mono font-black text-amber-700">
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
