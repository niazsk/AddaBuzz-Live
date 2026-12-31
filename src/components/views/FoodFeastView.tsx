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
  revealSalt: string | null;
  commitHash: string | null;
  myBets: { foodId: string; stake: number }[];
  mySettlements: FoodFeastSettlementView[];
  foods: FoodFeastFoodView[];
}

const PHASE_LABEL: Record<FoodFeastPublicState['phase'], string> = {
  BETTING: 'BETTING',
  DRAWING: 'DRAWING',
  RESULT: 'RESULT',
};

const FF_PROFIT_PREFIX = 'ff_profit_';
function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}
function readTodayProfit(): number {
  try {
    const v = Number(localStorage.getItem(FF_PROFIT_PREFIX + utcDayKey()) ?? 0);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}
function addTodayProfit(delta: number): number {
  const next = readTodayProfit() + Math.max(0, Math.floor(delta));
  try {
    localStorage.setItem(FF_PROFIT_PREFIX + utcDayKey(), String(next));
  } catch {
    /* storage blocked - keep in-memory value */
  }
  return next;
}
//** Crisp emoji food icons: large centered emoji matching the reference design. */
const FoodIcon3D: React.FC<{ id: string; className?: string; size?: 'lg' | 'md' | 'sm' }> = ({ id, className = 'h-10 w-10', size = 'md' }) => {
  const emojiMap: Record<string, string> = {
    salad: '🥗',
    pizza: '🍕',
    tomato: '🍅',
    turnip: '🥬',
    mushroom: '🍄',
    maize: '🌽',
    sausage: '🌭',
    drumstick: '🍗',
    shrimp: '🦐',
    meat: '🥩',
  };
  const emoji = emojiMap[id] ?? emojiMap.tomato;
  const emojiSize = { lg: 'text-[34px]', md: 'text-[30px]', sm: 'text-[16px]' }[size];
  return (
    <span role="img" aria-label={id} className={emojiSize} style={{ display: 'inline-block' }}>
      {emoji}
    </span>
  );
};
/** Compact jar icon (no emoji font dependency on Android WebView). */
const JackpotJarIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="ff-jar" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFE98F" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <rect x="7" y="2" width="10" height="3" rx="1.5" fill="#B45309" />
    <path d="M6 6h12l-1 13a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3L6 6z" fill="url(#ff-jar)" stroke="#B45309" strokeWidth="1.2" />
    <path d="M9 10c1-1.2 2-1.6 3-1.6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
    <circle cx="12" cy="15" r="2.6" fill="#FFF7D6" opacity="0.9" />
  </svg>
);
export const FoodFeastView: React.FC<FoodFeastViewProps> = ({
  currentUser,
  coinBalance,
  isOffline,
  onBack,
  onOpenAuth,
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
  const [showResultDetails, setShowResultDetails] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [profit, setProfit] = useState(() => readTodayProfit());
  const settledRef = useRef<Set<string>>(new Set());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const profitRef = useRef(readTodayProfit());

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

  // Server credits wins idempotently on DRAWING -> RESULT; the app only
  // records today's UTC profit for display once per settled round.
  useEffect(() => {
    if (!uid || !state?.mySettlements.length) return;
    const key = payoutKey(state.roundId, uid);
    if (settledRef.current.has(key)) return;
    const total = state.mySettlements.reduce((sum, s) => sum + s.payout + s.jackpot, 0);
    if (total <= 0) return;
    settledRef.current.add(key);
    profitRef.current = addTodayProfit(total);
    setProfit(profitRef.current);
    playBeep(900);
  }, [uid, state?.roundId, state?.mySettlements, playBeep]);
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
      if (coinBalance < chip) {
        setError('Not enough Coins.');
        return;
      }
      const roundId = state.roundId;
      const betKey = betLockKey(roundId, currentUser.uid, foodId);
      setPlacing((p) => ({ ...p, [foodId]: true }));
      setError(null);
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
        playBeep(600);      } catch (err) {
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

  useEffect(() => {
    if (state?.phase !== 'RESULT') setShowResultDetails(false);
  }, [state?.phase, state?.roundId]);

  const bettingOpen = Boolean(state) && state?.phase === 'BETTING' && !isOffline;
  const drawing = state?.phase === 'DRAWING';
  // Inline result banner replaces the blocking full-screen RESULT overlay.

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
    if (placing[foodId]) return;
    void handleBet(foodId);
  };

  // Result breakdown (server-provided values only - no invented audit data).
  const myBets = state?.myBets ?? [];
  const myStaked = myBets.reduce((sum, b) => sum + b.stake, 0);
  const myPayout = (state?.mySettlements ?? []).reduce((sum, s) => sum + s.payout + s.jackpot, 0);
  const matchedBets = drawnFood ? myBets.filter((b) => b.foodId === drawnFood.id) : [];
  // Wins are credited idempotently by the server on DRAWING -> RESULT.

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#DDF59B] text-[#1E5B33]"
      style={{ height: '100dvh' }}
    >
      {/* Candy orchard backdrop: bokeh dots + mint band behind the board */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,#F4FFC4_0%,transparent_42%),radial-gradient(circle_at_85%_12%,#F7FFD8_0%,transparent_38%),radial-gradient(circle_at_50%_100%,#CFF7E8_0%,transparent_55%),linear-gradient(180deg,#E9FFB9_0%,#D9F7A0_38%,#C9F3DD_62%,#DBF8EF_100%)]" />
        <div className="absolute left-[6%] top-[4%] h-5 w-5 rounded-full bg-[var(--bg-surface)]/60 blur-[2px]" />
        <div className="absolute left-[24%] top-[10%] h-8 w-8 rounded-full bg-[var(--bg-surface)]/50 blur-[3px]" />
        <div className="absolute right-[12%] top-[6%] h-6 w-6 rounded-full bg-[var(--bg-surface)]/60 blur-[2px]" />
        <div className="absolute right-[30%] top-[16%] h-4 w-4 rounded-full bg-[var(--bg-surface)]/55 blur-[2px]" />
        <div className="absolute left-[10%] top-[28%] h-7 w-7 rounded-full bg-[var(--bg-surface)]/45 blur-[3px]" />
        <div className="absolute right-[8%] top-[34%] h-9 w-9 rounded-full bg-[var(--bg-surface)]/40 blur-[4px]" />
        <div className="absolute bottom-[8%] left-[16%] h-6 w-6 rounded-full bg-[var(--bg-surface)]/50 blur-[3px]" />
        <div className="absolute bottom-[4%] right-[20%] h-5 w-5 rounded-full bg-[var(--bg-surface)]/55 blur-[2px]" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 px-3 pt-[calc(var(--safe-top)+0.5rem)] pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to games"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-[var(--text-primary)] shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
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
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-[var(--text-primary)] shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAudioOn((v) => !v)}
            aria-label={audioOn ? 'Mute sound' : 'Unmute sound'}
            aria-pressed={audioOn}
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-[var(--text-primary)] shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Game rules"
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#5FD97F] to-[#2FA85A] text-[var(--text-primary)] shadow-[0_6px_14px_-6px_rgba(19,101,53,0.9)] active:scale-95"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage: 3D flank icons + dome counter + today's profit */}
      <div className="relative z-10 flex shrink-0 items-center justify-center gap-2 px-3 pb-0.5 pt-0.5">
        <div className="flex h-14 w-14 rounded-full items-center justify-center border-2 border-white/85 bg-gradient-to-b from-[#A8EFC0] to-[#3FBF6B] shadow-[0_8px_16px_-8px_rgba(19,101,53,0.9),inset_0_2px_0_rgba(255,255,255,0.7)]">
          <FoodIcon3D id="salad" className="h-11 w-11" size="md" />
        </div>
        <div className="flex min-w-0 flex-col items-center">
          <div className="h-5 w-16 rounded-t-full border-[3px] border-b-0 border-white/70 bg-gradient-to-b from-[#8FE7A6] to-[#38B061] shadow-[inset_0_2px_0_rgba(255,255,255,0.5)]" />
          <div className="flex h-9 w-28 items-center justify-center rounded-2xl border-[3px] border-[#F7DD84] bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] shadow-[0_8px_18px_-10px_rgba(180,120,10,0.85),inset_0_2px_0_rgba(255,255,255,0.85)]">
            <span className="font-display text-xl font-black text-[#7A4A0A]">{secondsLeft}</span>
          </div>
          <span className="mt-0.5 rounded-full bg-[var(--bg-surface)]/60 px-2 py-px text-[9px] font-black text-[#2F7D45]">
            Today's profits {profit.toLocaleString()}
          </span>
        </div>
        <div className="flex h-12 w-12 rounded-full items-center justify-center border-2 border-white/85 bg-gradient-to-b from-[#A8EFC0] to-[#3FBF6B] shadow-[0_8px_16px_-8px_rgba(19,101,53,0.9),inset_0_2px_0_rgba(255,255,255,0.7)]">
          <FoodIcon3D id="pizza" className="h-11 w-11" size="md" />
        </div>
      </div>

      {/* Main yellow board */}
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="relative overflow-hidden rounded-[26px] border-[3px] border-[#F7DD84] bg-gradient-to-b from-[#FFF6B8] via-[#FFED82] to-[#FFDD55] px-2 pb-1.5 pt-1.5 shadow-[0_20px_40px_-24px_rgba(160,110,10,0.9),inset_0_2px_0_rgba(255,255,255,0.9)]">
          <div className="pointer-events-none absolute inset-0 rounded-[34px] bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.8),transparent_45%),radial-gradient(circle_at_8%_90%,rgba(255,255,255,0.35),transparent_30%),radial-gradient(circle_at_92%_85%,rgba(255,255,255,0.35),transparent_30%)]" />

          <div className="relative mb-1 flex items-center justify-between gap-2 rounded-xl border border-[#38B061]/35 bg-[var(--bg-surface)]/70 px-2 py-0.5">
            <span className="truncate text-[8.5px] font-black uppercase tracking-wider text-[#2F7D45]">
              Total Bet · {state?.roundId ?? '—'}
            </span>
            <span className="shrink-0 font-mono text-[11px] font-black tabular-nums text-[#1E6B3C]">
              {myStaked.toLocaleString()} Coins
            </span>
          </div>

          <div className="relative grid grid-cols-4 gap-x-1 gap-y-2">
            {(state?.foods ?? []).map((food, idx) => {
              const selected = selectedFood === food.id;
              const pendingBet = Boolean(placing[food.id]);
              const isDrawn = state?.phase === 'RESULT' && state?.drawnFoodId === food.id;
              const isSpinning = drawing && spinIndex === idx;
              return (
                <button
                  key={food.id}
                  type="button"
                  onClick={() => tapFood(food.id)}
                  disabled={!bettingOpen || pendingBet}
                  className={`group relative flex flex-col items-center pb-0.5 transition-transform ${
                    bettingOpen && !pendingBet ? 'active:scale-95' : ''
                  }`}
                  aria-pressed={selected}
                >
                  <span className="mb-px max-w-full truncate text-[8.5px] font-black tracking-tight text-[#2F7D45]">
                    {food.label}
                  </span>
                  <span
                    className={`relative grid h-[48px] w-[48px] place-items-center rounded-full border-[3px] border-emerald-300/80 shadow-[0_10px_20px_-10px_rgba(19,101,53,0.4),inset_0_2px_0_rgba(255,255,255,0.8),inset_0_-3px_0_rgba(120,80,0,0.1)] ${
                      isDrawn
                        ? 'border-[#FFB020] ring-4 ring-[#FFD84D]'
                        : isSpinning
                          ? 'border-[#38B061] ring-4 ring-[#8FE7A6]'
                          : selected
                            ? 'border-[#38B061] ring-4 ring-[#8FE7A6]/70'
                            : 'border-white'
                    }`}
                  >
                    <FoodIcon3D
                      id={food.id}
                      className="h-10 w-10 drop-shadow-[0_5px_10px_rgba(120,60,0,0.4)]"
                      size="lg"
                    />
                    {pendingBet && (
                      <span className="absolute inset-0 grid place-items-center rounded-full bg-[var(--bg-surface)]/70">
                        <Loader2 className="h-4 w-4 animate-spin text-[#2FA85A]" />
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 text-[8px] font-black text-[#F97316]">
                    win {food.multiplier}X
                  </span>
                  {state?.myBets?.some((b) => b.foodId === food.id) && (
                    <div className="absolute top-0 right-0 rounded-full bg-[#2FA85A] px-2 py-0.5 text-[7px] font-black text-[var(--text-primary)] shadow">
                      {state?.myBets.find((b) => b.foodId === food.id)?.stake.toLocaleString()}
                    </div>
                  )}
                </button>
              );
            })}
            {!state && (
              <div className="col-span-4 flex items-center justify-center py-10 text-[#2F7D45]/50">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
          </div>

          {error && (
            <p className="relative mt-2 rounded-xl border border-rose-400/40 bg-[var(--bg-surface)]/80 px-2.5 py-1.5 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Compact non-blocking inline result banner (auto-dismisses next round) */}
      {state?.phase === 'RESULT' && drawnFood && (
        <div className="relative z-10 shrink-0 px-3 pb-1">
          <div className="theme-dark-stage rounded-2xl border border-emerald-300/35 bg-[linear-gradient(135deg,rgba(11,42,27,0.96),rgba(6,26,17,0.97))] px-3 py-2 text-emerald-50 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.85)]">
            <div className="flex items-center gap-2.5">
              <FoodIcon3D id={drawnFood.id} className="h-10 w-10 shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-black">{drawnFood.label}</span>
                  <span className="rounded-full border border-amber-300/50 bg-amber-400/20 px-1.5 py-px font-mono text-[10px] font-black text-amber-200">
                    ×{drawnFood.multiplier}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-1.5 py-px text-[9px] font-bold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                    Settled
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <JackpotJarIcon className="h-3.5 w-3.5 shrink-0" />
                  <div className="h-1.5 min-w-[28px] flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300"
                      style={{ width: `${Math.min(100, ((state.jackpotProgress ?? 0) / (state.jackpotTarget ?? 1000)) * 100)}%` }}
                    />
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-mono text-[9px] font-black tabular-nums text-amber-200">
                    {Math.round(state.jackpotProgress ?? 0)}/{state.jackpotTarget ?? 1000}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {myPayout > 0 && (
                  <span className="font-mono text-[13px] font-black tabular-nums text-amber-200">
                    +{myPayout.toLocaleString()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowResultDetails((v) => !v)}
                  aria-expanded={showResultDetails}
                  className="rounded-full border border-white/20 bg-[var(--bg-surface)]/10 px-2 py-0.5 text-[9px] font-bold text-emerald-100 outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  {showResultDetails ? 'Hide details' : 'Details'}
                </button>
              </div>
            </div>

            {showResultDetails && (
              <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
                <p className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-300/80">
                  Result breakdown
                </p>
                <dl className="space-y-0.5 text-[10px]">
                  {[
                    ['Your bets', `${myBets.length} · staked ${myStaked.toLocaleString()}`],
                    ['Matched', `${matchedBets.length} on ${drawnFood.label}`],
                    ['Odds · roll', `${drawnFood.weight.toFixed(2)}% · ${state.rollUnit != null ? state.rollUnit.toFixed(4) : '—'}`],
                    ['Payout', `+${myPayout.toLocaleString()}${myPayout > 0 ? ' · credited' : ''}`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)]/[0.05] px-2 py-0.5">
                      <dt className="text-emerald-200/65">{label}</dt>
                      <dd className="truncate font-mono font-bold text-emerald-50">{value}</dd>
                    </div>
                  ))}
                </dl>
                <details className="text-[9px] text-emerald-200/45">
                  <summary className="cursor-pointer select-none">Fairness proof</summary>
                  <p className="mt-0.5 break-all font-mono">
                    commit {state.commitHash ?? '—'}
                    {state.revealSalt ? ` · salt ${state.revealSalt.slice(0, 8)}` : ''}
                  </p>
                </details>
                {topThree.length > 0 && (
                  <div className="rounded-lg bg-[var(--bg-surface)]/[0.05] px-2 py-1">
                    <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.16em] text-amber-200/85">
                      <Crown className="h-3 w-3 text-amber-300" /> Top winners
                    </p>
                    <ol className="mt-0.5 space-y-0.5">
                      {topThree.map((w, i) => (
                        <li key={`${w.uid}-${w.roundId}-${i}`} className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="truncate text-emerald-100/85">#{i + 1} @{w.uid.slice(0, 6)}</span>
                          <span className="shrink-0 font-mono font-black tabular-nums text-amber-200">
                            +{w.payout.toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* History strip */}
      <div className="relative z-10 flex shrink-0 items-center gap-1 px-3 pb-0.5">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-full border-2 border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 shadow-[0_6px_14px_-10px_rgba(19,101,53,0.7)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 rounded-full bg-[#FFB020] px-1.5 py-0.5 text-[7px] font-black text-[var(--text-primary)]">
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
                  <FoodIcon3D id={food?.id ?? ''} className="inline h-4 w-4 align-middle" />
                </span>
              );
            })
          ) : (
            <span className="text-[10px] font-semibold text-[#2F7D45]/60">No rounds yet</span>
          )}
        </div>
        <span className="grid h-7 w-9 shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)]/80 bg-gradient-to-b from-emerald-400 to-emerald-500 text-[12px] text-[var(--text-primary)] shadow-[0_6px_14px_-10px_rgba(16,185,129,0.9)]">
          ⇄
        </span>
      </div>

      {/* Pinned bet controls */}
      <div className="relative z-10 shrink-0 px-3 pb-[max(0.35rem,var(--safe-bottom))] pt-0">
        {/* Chips */}
        <div className="flex items-center justify-between gap-2">
          {FOOD_FEAST_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              aria-pressed={chip === c}
              className={`relative flex-1 rounded-2xl border-[3px] px-1 py-1.5 font-mono text-[12px] font-black tabular-nums transition-all active:scale-95 ${
                chip === c
                  ? 'border-[#FFE98F] bg-gradient-to-b from-[#FFD84D] to-[#FFB020] text-[var(--text-primary)] shadow-[0_8px_16px_-8px_rgba(180,120,10,0.9),inset_0_2px_0_rgba(255,255,255,0.7)]'
                  : 'border-[var(--bg-surface)]/70 bg-gradient-to-b from-emerald-400/80 to-emerald-500/80 text-[var(--text-primary)] shadow-[0_6px_14px_-8px_rgba(16,185,129,0.9),inset_0_2px_0_rgba(255,255,255,0.45)]'
              }`}
            >
              {c >= 1000 ? `${c / 1000}` : c}
              {c >= 1000 ? 'K' : ''}
            </button>
          ))}
        </div>

        {/* Balance bar */}
        <div className="mt-2 flex items-center gap-2 rounded-full border-2 border-white/70 bg-gradient-to-b from-[#4CCB74] to-[#239B4F] py-1 pl-1.5 pr-2 shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--bg-surface)]/25 text-amber-200">
            <Coins className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-[13px] font-black tabular-nums text-[var(--text-primary)]">
            {coinBalance.toLocaleString()}
          </span>
        </div>

        {/* Jackpot jar + pool */}
        <div className="mt-1.5 flex items-center gap-1 px-1">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-white/80 bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] shadow-[0_4px_10px_-6px_rgba(180,120,10,0.9)]">
            <JackpotJarIcon className="h-4 w-4" />
          </span>
          <div className="h-2 min-w-[24px] flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FFB020] to-[#FFD84D] transition-all"
              style={{
                width: `${Math.min(100, ((state?.jackpotProgress ?? 0) / (state?.jackpotTarget ?? 1000)) * 100)}%`,
              }}
            />
          </div>
          <span className="shrink-0 whitespace-nowrap font-mono text-[9px] font-black tabular-nums text-[#2F7D45]">
            {Math.round(state?.jackpotProgress ?? 0)}/{state?.jackpotTarget ?? 1000}
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--bg-surface)]/60 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[#2F7D45]">
            Pool {state ? state.poolCoins.toLocaleString() : 0}
          </span>
        </div>

        {/* Winner ticker */}
        <div className="mt-1.5 flex items-center gap-1.5 rounded-full border-2 border-white/80 bg-gradient-to-b from-[#FFE98F] to-[#FFC94A] px-2.5 py-1 text-[10px] font-bold text-[#7A4A0A] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#8A5A00]" />
          <span className="min-w-0 truncate">
            {topThree[0]
              ? `@${topThree[0].uid.slice(0, 6)}… won ${topThree[0].payout.toLocaleString()} Coins`
              : 'Feeling lucky? Pick a food and press BET'}
          </span>
        </div>
      </div>

      {/* Rules sheet */}
      {showRules && (
        <div className="absolute inset-0 z-[60] flex items-end justify-center bg-[var(--bg-surface)]/40 p-0 backdrop-blur-sm" onClick={() => setShowRules(false)}>
          <div
            className="w-full max-w-md rounded-t-[30px] border-t-[3px] border-[#F7DD84] bg-[#FFFBE8] p-5 pb-[calc(var(--safe-bottom)+1rem)] text-[#1E6B3C] shadow-2xl"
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
              <li>• If your food is drawn you win stake × multiplier (×4.5 to ×45), never less than your stake.</li>
              <li>• One bet per food per round; you may back multiple different foods. Base odds return ~89.5% over time before the pool guard.</li>
              <li>• 🏺 Jackpot: drawn meat with a 5,000+ bet awards the full jar (up to 1,000) to the single highest-stake eligible bettor.</li>
              <li>• Draws use server commit-reveal and payouts are credited server-side; rounds run automatically: betting → drawing → result.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Ranking / history sheet */}
      {showRank && (
        <div className="absolute inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm" onClick={() => setShowRank(false)}>
          <div
            className="w-full max-w-md rounded-t-[30px] border-t-[3px] border-[#F7DD84] bg-[#FFFBE8] p-5 pb-[calc(var(--safe-bottom)+1rem)] text-[#1E6B3C] shadow-2xl"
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
                      <FoodIcon3D id={food?.id ?? ''} className="inline h-4 w-4 align-middle" /> {h.roundId}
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
