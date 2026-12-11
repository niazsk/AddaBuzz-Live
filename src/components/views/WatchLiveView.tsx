import React, { useEffect, useState } from 'react';
import { Clock, Gift, Radio, Timer, Users, X } from 'lucide-react';
import { RewardProfile, UserProfile, WalletTransaction } from '../../types/app';
import {
  MULTI_GUEST_DAILY_BOARD_MINUTES,
  MULTI_GUEST_MIN_SESSION_MINUTES,
} from '../../lib/depositPolicy';

interface WatchLiveViewProps {
  currentUser: UserProfile;
  rewardProfile: RewardProfile | null;
  transactions?: WalletTransaction[];
  /** Daily Gift/Lucky target for the current deposit tier (300 / 600 / 1000). */
  giftTarget: number;
  onOpenLive?: () => void;
  onClose?: () => void;
}

const SESSION_KEY = 'addabuzz_mg_session_start';

const mmss = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
};

/**
 * Watch Live panel: how long the user has sat in Multi-Guest broad (today's
 * total, the running session and the 5-minute session rule) and the Gift/Lucky
 * totals against the daily claim target. Reads the same reward profile that
 * feeds the daily Broad Reward claim, so the numbers stay in sync.
 */
export const WatchLiveView: React.FC<WatchLiveViewProps> = ({
  currentUser,
  rewardProfile,
  transactions = [],
  giftTarget,
  onOpenLive,
  onClose,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const boardSeconds = Number(rewardProfile?.boardSeconds ?? 0);
  const boardMinutes = Math.floor(boardSeconds / 60);
  const boardPct = Math.min(100, Math.round((boardMinutes / MULTI_GUEST_DAILY_BOARD_MINUTES) * 100));

  const sessionStartRaw = Number(window.localStorage.getItem(SESSION_KEY) ?? 0);
  const sessionStartMs = Number.isFinite(sessionStartRaw) && sessionStartRaw > 0 ? sessionStartRaw : 0;
  const sessionSeconds = sessionStartMs > 0 ? Math.floor((nowMs - sessionStartMs) / 1000) : 0;
  const sessionQualified = sessionSeconds >= MULTI_GUEST_MIN_SESSION_MINUTES * 60;

  const giftsToday = Number(rewardProfile?.giftsSent ?? 0);
  const giftPct = giftTarget > 0 ? Math.min(100, Math.round((giftsToday / giftTarget) * 100)) : 0;
  const giftCredits = transactions.filter(
    (t) =>
      t.currency === 'DIAMOND' &&
      t.direction === 'CREDIT' &&
      t.idempotencyKey.startsWith('gift_')
  );
  const luckyCount = giftCredits.filter((t) => /won|lucky/i.test(t.reason)).length;
  const giftCount = giftCredits.length - luckyCount;
  const totalGiftDiamonds = giftCredits.reduce((sum, t) => sum + Number(t.amount ?? 0), 0);

  const card = 'rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5';

  return (
    <section className="rounded-2xl border border-sky-400/25 bg-sky-400/[0.06] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold text-white">
          <Radio className="h-4 w-4 text-sky-400" />
          Watch Live
        </h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Watch Live"
            className="h-7 w-7 rounded-lg border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-300">
        Multi-Guest broad-এ আপনার বসার সময় ও পাওয়া Gift/Lucky এখানে লাইভ দেখা যায়। এই সংখ্যাগুলোই
        দৈনিক Broad Reward ক্লেইমের হিসাবে ব্যবহার হয়।
      </p>

      <div className="grid grid-cols-2 gap-2">
        <div className={card}>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">আজকের বোর্ড টাইম</p>
          <p className="inline-flex items-center gap-1 font-mono text-xs font-bold text-white">
            <Clock className="h-3 w-3 text-sky-400" /> {mmss(boardSeconds)}
          </p>
        </div>
        <div className={card}>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">চলমান সেশন</p>
          <p className="inline-flex items-center gap-1 font-mono text-xs font-bold text-white">
            <Timer className="h-3 w-3 text-emerald-400" /> {mmss(sessionSeconds)}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-300">
            দৈনিক টার্গেট {MULTI_GUEST_DAILY_BOARD_MINUTES} মিনিট (৩ ঘণ্টা)
          </span>
          <span className="font-mono text-white">{boardMinutes} / {MULTI_GUEST_DAILY_BOARD_MINUTES} min</span>
        </div>
        <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
          <div className="h-full bg-sky-500" style={{ width: `${boardPct}%` }} />
        </div>
      </div>

      <div
        className={`rounded-xl border px-3 py-2 text-[11px] ${
          sessionQualified
            ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-200'
            : 'border-amber-500/30 bg-amber-500/[0.08] text-amber-200'
        }`}
      >
        {sessionStartMs > 0
          ? sessionQualified
            ? `✅ ${MULTI_GUEST_MIN_SESSION_MINUTES} মিনিট সেশন পূর্ণ — এই সেশনের সময় গণনা হচ্ছে।`
            : `⏳ ${MULTI_GUEST_MIN_SESSION_MINUTES} মিনিট পূর্ণ হলে সেশন গণনা হবে (${Math.max(
                0,
                MULTI_GUEST_MIN_SESSION_MINUTES - Math.floor(sessionSeconds / 60)
              )} মিনিট বাকি)।`
          : 'কোনো চলমান সেশন নেই — Multi-Guest রুমে ঢুকলে সেশন শুরু হবে।'}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className={card}>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Gift (সর্বশেষ লেনদেন)</p>
          <p className="inline-flex items-center gap-1 font-mono text-xs font-bold text-white">
            <Gift className="h-3 w-3 text-amber-400" /> {giftCount.toLocaleString()}
          </p>
        </div>
        <div className={card}>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Lucky (সর্বশেষ লেনদেন)</p>
          <p className="inline-flex items-center gap-1 font-mono text-xs font-bold text-white">
            <Gift className="h-3 w-3 text-fuchsia-400" /> {luckyCount.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-300">
            <Gift className="h-3 w-3 text-amber-400" /> আজকের Gift / Lucky (টার্গেট {giftTarget.toLocaleString()})
          </span>
          <span className="font-mono text-white">{giftsToday.toLocaleString()}</span>
        </div>
        <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
          <div className="h-full bg-amber-400" style={{ width: `${giftPct}%` }} />
        </div>
        <p className="text-[10px] text-slate-500">
          মোট প্রাপ্ত gift diamond: {totalGiftDiamonds.toLocaleString()} 💎 (সর্বশেষ লেনদেন থেকে)
        </p>
      </div>

      {onOpenLive && (
        <button
          type="button"
          onClick={onOpenLive}
          className="w-full h-10 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-xs font-bold text-[#04121A] inline-flex items-center justify-center gap-2"
        >
          <Users className="h-4 w-4" />
          Live Room দেখুন
        </button>
      )}

      <p className="text-[10px] text-slate-500">
        শুধু Multi-Guest বোর্ডে থাকার সময় গণনা হয়। @{currentUser.username}
      </p>
    </section>
  );
};
