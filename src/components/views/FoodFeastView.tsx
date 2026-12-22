import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Coins, History, Loader2, Trophy } from 'lucide-react';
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
  const settledRef = useRef<Set<string>>(new Set());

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

  // Settle my win exactly once per round (idempotent wallet key).
  useEffect(() => {
    if (!uid || !state?.mySettlement) return;
    const key = payoutKey(state.roundId, uid);
    if (settledRef.current.has(key)) return;
    const total = state.mySettlement.payout + state.mySettlement.jackpot;
    if (total <= 0) return;
    settledRef.current.add(key);
    void gameCoinCredit(uid, total, `Food Feast win (${state.mySettlement.foodId})`, key).catch(
      () => {
        settledRef.current.delete(key);
      }
    );
  }, [uid, state?.roundId, state?.mySettlement]);

  const secondsLeft = state ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;

  const drawnFood = useMemo(
    () => (state?.drawnFoodId ? state.foods.find((f) => f.id === state.drawnFoodId) ?? null : null),
    [state?.drawnFoodId, state?.foods]
  );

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
  ]);

  return (
    <div
      className="theme-dark-stage fixed inset-0 z-40 flex flex-col bg-[#080B12] text-white"
      style={{ height: '100dvh' }}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 px-3 pt-[calc(var(--safe-top)+0.5rem)] pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to games"
          className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold">Food Feast Arena</p>
          <p className="text-[10px] text-slate-400">
            {state ? `Round ${state.roundId} · ${state.players} playing` : 'Connecting…'}
          </p>
        </div>
        <span
          className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black tracking-wide ${
            state?.phase === 'BETTING'
              ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30'
              : 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/30'
          }`}
        >
          {state ? PHASE_LABEL[state.phase] : '…'} {state ? `${secondsLeft}s` : ''}
        </span>
        <span className="shrink-0 rounded-full border border-amber-300/25 bg-amber-400/[0.08] px-2 py-0.5 font-mono text-[10px] font-black tabular-nums text-amber-300">
          🏺 {state ? Math.round(state.jackpotProgress) : 0}/{state?.jackpotTarget ?? 1000}
        </span>
      </div>

      {/* Balance / recharge */}
      <div className="flex shrink-0 items-center gap-2 px-3 py-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-bold text-amber-200">
          <Coins className="h-3 w-3" />
          <span className="font-mono tabular-nums">{coinBalance.toLocaleString()}</span>
        </span>
        <button
          type="button"
          onClick={onRecharge}
          className="rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 px-3 py-1 text-[10px] font-extrabold text-[#04211F]"
        >
          Recharge
        </button>
        <span className="ml-auto rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
          Pool {state ? state.poolCoins.toLocaleString() : 0}
        </span>
      </div>

      {/* History strip */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <History className="h-3 w-3 shrink-0 text-slate-500" />
        {state?.history.length ? (
          state.history.map((h) => {
            const food = state.foods.find((f) => f.id === h.foodId);
            return (
              <span
                key={h.roundId + h.at}
                className="shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-bold"
                title={`${h.roundId}: ${food?.label ?? h.foodId}`}
              >
                {food?.emoji ?? '🍽'} ×{food?.multiplier ?? ''}
              </span>
            );
          })
        ) : (
          <span className="text-[10px] text-slate-500">No rounds yet</span>
        )}
      </div>

      {/* Food board */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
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
                disabled={state?.phase !== 'BETTING' || Boolean(state?.myBet)}
                className={`relative flex flex-col items-center rounded-xl border px-1 py-2 transition-all disabled:opacity-80 ${
                  isDrawn
                    ? 'border-amber-300/80 bg-amber-400/15 shadow-[0_0_18px_-4px_rgba(251,191,36,0.9)]'
                    : selected
                      ? 'border-cyan-300/70 bg-cyan-400/10'
                      : 'border-white/[0.07] bg-white/[0.03]'
                }`}
                style={selected ? { borderColor: food.accentHex } : undefined}
                aria-pressed={selected}
              >
                <span className="text-xl leading-none">{food.emoji}</span>
                <span className="mt-1 text-[9px] font-bold text-slate-200">{food.label}</span>
                <span className="text-[9px] font-black tabular-nums" style={{ color: food.accentHex }}>
                  ×{food.multiplier}
                </span>
                {mine && (
                  <span className="absolute -top-1 right-1 rounded-full bg-emerald-500 px-1 text-[7px] font-black text-emerald-950">
                    YOU
                  </span>
                )}
              </button>
            );
          })}
          {!state && (
            <div className="col-span-4 flex items-center justify-center py-10 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
        </div>

        {state?.myBet && (
          <p className="mt-2 rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-emerald-200">
            Your bet: {state.myBet.stake.toLocaleString()} Coins on {state.myBet.foodId} this round.
          </p>
        )}
        {error && (
          <p className="mt-2 rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-200">
            {error}
          </p>
        )}
      </div>

      {/* Pinned bet controls */}
      <div className="shrink-0 border-t border-white/[0.08] bg-[#0A0E17]/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-1.5">
          {FOOD_FEAST_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              aria-pressed={chip === c}
              className={`flex-1 rounded-full px-1 py-1.5 font-mono text-[10px] font-black tabular-nums transition-all ${
                chip === c
                  ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-[#241804] ring-2 ring-amber-100/50'
                  : 'border border-white/10 bg-white/[0.05] text-slate-300'
              }`}
            >
              {c >= 1000 ? `${c / 1000}K` : c}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleBet()}
          disabled={busy || isOffline || !state || state.phase !== 'BETTING' || Boolean(state?.myBet)}
          className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 text-sm font-extrabold text-[#03251F] shadow-[0_10px_28px_-14px_rgba(20,184,166,0.9)] disabled:opacity-45"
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

      {/* Result modal */}
      {state?.phase === 'RESULT' && drawnFood && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/70 p-6 backdrop-blur-sm">
          <div className="w-full max-w-[300px] rounded-3xl border border-amber-300/30 bg-[#0E1220] p-5 text-center shadow-2xl">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
              Round {state.roundId}
            </p>
            <div className="mt-3 text-5xl leading-none">{drawnFood.emoji}</div>
            <p className="mt-2 text-sm font-bold text-white">{drawnFood.label}</p>
            <p className="text-[11px] font-black" style={{ color: drawnFood.accentHex }}>
              ×{drawnFood.multiplier}
            </p>
            {state.mySettlement ? (
              <p className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-200">
                <Trophy className="mr-1 inline h-3.5 w-3.5" />
                You won {(state.mySettlement.payout + state.mySettlement.jackpot).toLocaleString()} Coins
                {state.mySettlement.jackpot > 0 ? ' (JACKPOT!)' : ''}
              </p>
            ) : (
              <p className="mt-3 text-[11px] text-slate-400">
                {state.myBet ? 'Better luck next round!' : 'Next round starts shortly.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
