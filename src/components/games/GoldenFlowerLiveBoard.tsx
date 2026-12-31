import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Info,
  RotateCcw,
  Volume2,
  VolumeX,
  Users,
  X,
} from 'lucide-react';
import {
  GF_CHIPS,
  GF_CHIP_LABEL,
  GF_CHIP_STYLE,
  GF_DRAW_MS,
  GF_LOCK_MS,
  GF_RULES_FLOW,
  GF_SEATS,
  GF_SETTLED_MS,
  HAND_RANKINGS,
  formatCoins,
} from '../../games/goldenFlower/config';
import { GfEvent, GfSnapshot, GfBoardEngine } from '../../games/goldenFlower/engine';
import { fmAudio, setMuted, unlockAudio } from '../../games/fruitManor/audio';
import { GfCardView } from './GfCardView';

interface GoldenFlowerLiveBoardProps {
  currentUser: { uid: string; displayName: string };
  coinBalance: number;
  isOffline: boolean;
  onBack: () => void;
}

type ToastTone = 'info' | 'good' | 'bad';

const PHASE_LABEL: Record<string, string> = {
  OPEN: 'Betting',
  LOCKED: 'Dealing',
  DRAWN: 'Reveal',
  SETTLED: 'Settled',
  VOIDED: 'Voided',
};

export const GoldenFlowerLiveBoard: React.FC<GoldenFlowerLiveBoardProps> = ({
  currentUser,
  coinBalance,
  isOffline,
  onBack,
}) => {
  const engineRef = useRef<GfBoardEngine | null>(null);
  const [snap, setSnap] = useState<GfSnapshot | null>(null);
  const [chip, setChip] = useState<number>(10);
  const [error, setError] = useState<string | null>(null);
  const [lastSettled, setLastSettled] = useState<{ roundId: string; net: number } | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: ToastTone } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem('gf_sound') !== 'off');
  const [motionOn, setMotionOn] = useState(() => localStorage.getItem('gf_motion') !== 'off');
  const toastTimer = useRef<number | null>(null);

  const showToast = (msg: string, tone: ToastTone = 'info') => {
    setToast({ msg, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    setMuted(!soundOn);
  }, [soundOn]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    const engine = new GfBoardEngine(currentUser.uid, currentUser.displayName || 'Player');
    engineRef.current = engine;
    const unsub = engine.subscribe(setSnap);
    const off = engine.onEvent((ev: GfEvent) => {
      if (ev.type === 'phase') {
        if (ev.phase === 'LOCKED') fmAudio.lock();
        if (ev.phase === 'OPEN') fmAudio.roundStart();
      } else if (ev.type === 'drawn') {
        fmAudio.confirm();
      } else if (ev.type === 'settled') {
        setLastSettled({ roundId: ev.roundId, net: ev.net });
        setError(null);
        if (ev.net > 0) {
          (ev.net >= 5000 ? fmAudio.bigWin : fmAudio.win)();
          showToast(`You won +${formatCoins(ev.net)} Coins`, 'good');
        } else if (ev.net < 0) {
          fmAudio.lose();
          showToast(`You lost ${formatCoins(Math.abs(ev.net))} Coins`, 'bad');
        }
      } else if (ev.type === 'betsAccepted') {
        fmAudio.place();
        setError(null);
      } else if (ev.type === 'betCancelled') {
        fmAudio.cancel();
        setError(null);
        showToast(`Undo — ${formatCoins(ev.refunded)} Coins returned`, 'good');
      } else if (ev.type === 'rejected') {
        fmAudio.reject();
        setError(ev.reason);
      }
    });
    return () => {
      unsub();
      off();
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.uid]);

  const phase = snap?.round.phase ?? 'OPEN';
  const revealed = (phase === 'DRAWN' || phase === 'SETTLED') && !!snap?.round.seatCards;
  const bettingOpen = phase === 'OPEN' && !isOffline && (snap?.config.enabled ?? true);
  const msLeft = Math.max(0, (snap?.phaseEndsAt ?? 0) - Date.now());
  const secsLeft = Math.ceil(msLeft / 1000);
  const phaseTotal =
    phase === 'OPEN'
      ? snap?.config.openMs ?? 20000
      : phase === 'LOCKED'
      ? GF_LOCK_MS
      : phase === 'DRAWN'
      ? GF_DRAW_MS
      : GF_SETTLED_MS;
  const progress = Math.max(0, Math.min(1, msLeft / phaseTotal));
  const winnerSeat = snap?.round.winnerSeat ?? null;
  const myStake = snap?.myBets.reduce((s, b) => s + b.stake, 0) ?? 0;
  const settledNet =
    lastSettled && snap && lastSettled.roundId === snap.round.roundId ? lastSettled.net : null;
  const recent = useMemo(() => (snap?.recentResults ?? []).slice(0, 8), [snap?.recentResults]);
  const paused = snap ? !snap.config.enabled : false;

  const tapSeat = async (seat: number) => {
    unlockAudio();
    const engine = engineRef.current;
    if (!engine || !snap) return;
    if (!bettingOpen) {
      fmAudio.reject();
      setError(
        !snap.config.enabled ? 'Golden Flower is paused.' : 'Betting is closed — next round soon.'
      );
      return;
    }
    if (chip > coinBalance) {
      fmAudio.reject();
      setError('Not enough Coins for this chip.');
      return;
    }
    fmAudio.chip();
    const key = `gf-b-${snap.round.roundId}-${currentUser.uid}-${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    await engine.placeBet(seat, chip, coinBalance, key);
  };

  const undo = () => {
    unlockAudio();
    const res = engineRef.current?.cancelLastBet();
    if (res && !res.ok) setError(res.reason ?? 'Nothing to undo.');
    else setError(null);
  };

  return (
    <div
      className={`flex h-full min-h-0 flex-col gap-1 overflow-hidden p-1.5 ${
        motionOn ? '' : 'gf-still'
      }`}
      role="group"
      aria-label="Golden Flower live board"
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chat"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-white/15 bg-[var(--bg-surface)]/[0.06] text-slate-200 hover:bg-[var(--bg-surface)]/[0.14]"
        >
          <ArrowLeft className="h-3 w-3" />
        </button>
        <span className="min-w-0 truncate font-mono text-[9px] font-bold text-slate-300">
          {snap?.round.roundId || 'Connecting…'}
        </span>
        {revealed && winnerSeat !== null ? (
          <span className="min-w-0 shrink-0 truncate text-[8px] font-bold text-amber-200">
            Seat {GF_SEATS[winnerSeat].letter} wins
            {snap?.round.seatCats?.[String(winnerSeat)]
              ? ` · ${snap.round.seatCats[String(winnerSeat)]}`
              : ''}
          </span>
        ) : (
          <span
            className={`shrink-0 rounded-full px-1 py-px text-[7px] font-bold uppercase tracking-wide ${
              phase === 'OPEN'
                ? 'bg-emerald-400/15 text-emerald-300'
                : phase === 'VOIDED'
                ? 'bg-rose-400/15 text-rose-300'
                : 'bg-amber-400/15 text-amber-300'
            }`}
          >
            {PHASE_LABEL[phase] ?? phase}
          </span>
        )}
        <span
          className={`shrink-0 rounded-full px-1 py-px font-mono text-[9px] font-black tabular-nums ${
            phase === 'OPEN' && secsLeft <= 5
              ? 'bg-rose-500/20 text-rose-300'
              : 'bg-[var(--bg-surface)]/[0.06] text-slate-200'
          }`}
        >
          {snap ? `${secsLeft}s` : '–'}
        </span>
        <button
          type="button"
          onClick={() => {
            const next = !soundOn;
            setSoundOn(next);
            localStorage.setItem('gf_sound', next ? 'on' : 'off');
            if (next) {
              unlockAudio();
              fmAudio.chip();
            }
          }}
          aria-label={soundOn ? 'Mute game sound' : 'Unmute game sound'}
          aria-pressed={soundOn}
          className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-[var(--bg-surface)]/[0.05] text-slate-300 hover:text-[var(--text-primary)]"
        >
          {soundOn ? <Volume2 className="h-2.5 w-2.5" /> : <VolumeX className="h-2.5 w-2.5" />}
        </button>
        <button
          type="button"
          onClick={() => setShowRules(true)}
          aria-label="Golden Flower rules"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-[var(--bg-surface)]/[0.05] text-slate-300 hover:text-[var(--text-primary)]"
        >
          <Info className="h-2.5 w-2.5" />
        </button>
        <span className="ml-auto flex shrink-0 items-center gap-0.5 rounded-full border border-amber-300/25 bg-amber-400/[0.08] px-1 py-px">
          <Coins className="h-2.5 w-2.5 text-amber-300" />
          <span className="font-mono text-[9px] font-black tabular-nums text-amber-300">
            {formatCoins(coinBalance)}
          </span>
        </span>
      </div>

      {/* Round clock progress */}
      <div className="h-0.5 overflow-hidden rounded-full bg-[var(--bg-surface)]/[0.07]">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            phase === 'OPEN' ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {/* Always-visible history bar: recent winning seats + table info */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-md border border-white/[0.07] bg-[#0B1220]/80 px-1.5 py-1 text-[8px] font-semibold text-slate-400 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--bg-surface)]/[0.06] px-1 py-px">
          <Users className="h-2.5 w-2.5" /> {snap?.players ?? 0}
        </span>
        <span className="shrink-0 text-[7px] font-bold uppercase tracking-[0.12em] text-slate-500">
          Recent
        </span>
        {recent.length === 0 ? (
          <span className="shrink-0 text-[8px] text-slate-500">Waiting…</span>
        ) : (
          recent.map((r) => {
            const info = GF_SEATS[r.seat];
            const color = info?.color ?? '#e2e8f0';
            return (
              <span
                key={r.roundId}
                className="grid h-4 w-4 shrink-0 place-items-center rounded-full font-display text-[9px] font-black italic ring-1"
                style={{
                  color,
                  backgroundColor: `${color}26`,
                  borderColor: `${color}66`,
                  boxShadow: `0 0 0 1px ${color}22`,
                }}
                title={`Round ${r.roundId} — seat ${info?.letter ?? '?'} won`}
              >
                {info?.letter ?? '?'}
              </span>
            );
          })
        )}
        <span className="ml-auto shrink-0 pl-1 font-mono text-[8px] font-bold tabular-nums text-slate-400">
          {settledNet !== null ? (
            <span className={settledNet >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
              You {settledNet >= 0 ? '+' : '−'}
              {formatCoins(Math.abs(settledNet))}
            </span>
          ) : (
            'pays ×2.98'
          )}
        </span>
      </div>

      {paused && (
        <p className="rounded-md border border-rose-400/25 bg-rose-500/10 px-1.5 py-0.5 text-[8px] font-semibold leading-tight text-rose-200">
          Golden Flower is paused by the admin — open stakes are refunded automatically.
        </p>
      )}
      {isOffline && (
        <p className="rounded-md border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 text-[8px] font-semibold leading-tight text-amber-200">
          You are offline — the shared board reconnects automatically.
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col justify-start gap-1 overflow-hidden">
      <div className="grid grid-cols-3 gap-1">
        {GF_SEATS.map((s) => {
          const cards = snap?.round.seatCards?.[String(s.seat)] ?? null;
          const isWinner = revealed && winnerSeat === s.seat;
          const mySeatStake = snap?.myBySeat[s.seat] ?? 0;
          return (
            <button
              key={s.seat}
              type="button"
              onClick={() => void tapSeat(s.seat)}
              aria-label={`Bet ${GF_CHIP_LABEL[chip]} on seat ${s.letter}`}
              aria-disabled={!bettingOpen}
              className={`relative flex flex-col items-center rounded-lg border px-0.5 py-0.5 transition-all ${
                isWinner
                  ? 'border-amber-300/70 bg-amber-400/[0.10] shadow-[0_0_16px_-6px_rgba(251,191,36,0.55)]'
                  : bettingOpen
                  ? 'border-amber-300/25 bg-[#221607]/75 hover:border-amber-300/60 active:scale-[0.97]'
                  : 'border-white/[0.07] bg-[#161006]/70'
              }`}
            >
              <div className="relative flex -space-x-4">
                {[0, 1, 2].map((i) => (
                  <GfCardView
                    key={i}
                    tiny
                    card={revealed ? cards?.[i] ?? null : null}
                    faceDown={!revealed}
                    delay={revealed ? i * 90 + s.seat * 40 : 0}
                  />
                ))}
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded border border-amber-300/40 bg-[#2A1A06]/95 px-1 text-[6px] font-black leading-tight text-amber-200">
                  ×2.98
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1">
                <span className="font-display text-xs font-black italic leading-none" style={{ color: s.color }}>
                  {s.letter}
                </span>
                <img
                  src={s.image}
                  alt={`Dealer ${s.dealer}`}
                  className="h-5 w-5 rounded-full border object-cover"
                  style={{ borderColor: s.color }}
                />
                <span className="font-mono text-[7px] font-black tabular-nums text-amber-300">
                  {formatCoins(snap?.potBySeat[s.seat] ?? 0)}
                </span>
              </div>
              <span className="h-2 text-[6px] font-semibold leading-none text-amber-200">
                {mySeatStake > 0 ? `Me ${formatCoins(mySeatStake)}` : ''}
              </span>
            </button>
          );
        })}
      </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={undo}
          disabled={!bettingOpen || myStake === 0}
          aria-label="Undo last bet"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-[var(--bg-surface)]/[0.05] text-slate-300 hover:text-[var(--text-primary)] disabled:opacity-35"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
        {GF_CHIPS.map((c) => {
          const st = GF_CHIP_STYLE[c];
          const selected = chip === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => {
                unlockAudio();
                fmAudio.chip();
                setChip(c);
              }}
              aria-label={`Select ${GF_CHIP_LABEL[c]} chip`}
              aria-pressed={selected}
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 font-mono text-[6.5px] font-black transition-transform ${
                selected ? 'scale-105' : 'opacity-80'
              } ${coinBalance >= c ? '' : 'opacity-40 saturate-50'}`}
              style={{
                borderColor: st.ring,
                backgroundColor: st.face,
                color: st.text,
                boxShadow: selected
                  ? `0 0 0 1.5px rgba(255,255,255,0.55), 0 0 12px -2px ${st.ring}`
                  : undefined,
              }}
            >
              {GF_CHIP_LABEL[c]}
            </button>
          );
        })}
        <span className="ml-auto shrink-0 font-mono text-[9px] font-bold tabular-nums text-slate-200">
          {formatCoins(myStake)}
        </span>
      </div>

      {snap?.error && (
        <p className="rounded-md border border-rose-400/25 bg-rose-500/10 px-1.5 py-0.5 text-[8px] text-rose-200">
          {snap.error}
        </p>
      )}
      {error && <p className="text-[8px] font-medium leading-tight text-rose-300">{error}</p>}

      {toast && (
        <div
          className={`gf-sheet fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold shadow-xl ${
            toast.tone === 'good'
              ? 'border-emerald-300/40 bg-emerald-950/95 text-emerald-200'
              : toast.tone === 'bad'
              ? 'border-rose-300/40 bg-rose-950/95 text-rose-200'
              : 'border-white/15 bg-[#111420]/95 text-slate-200'
          }`}
          role="status"
        >
          {toast.msg}
        </div>
      )}

      {showRules && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-[var(--bg-surface)]/70 p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="gf-sheet max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1120] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">How to play</h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                aria-label="Close rules"
                className="text-slate-400 hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-[11px] leading-relaxed text-slate-300">
              {GF_RULES_FLOW.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ol>
            <h3 className="mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
              Hand rankings (best first)
            </h3>
            <div className="mt-2 space-y-1">
              {HAND_RANKINGS.map((h) => (
                <p key={h.cat} className="flex justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-amber-200">{h.name}</span>
                  <span className="text-right text-slate-400">{h.def}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
