import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2, Gift, Lock, Play, Sparkles, Timer, Users } from 'lucide-react';
import { RewardProfile, UserProfile, WalletTransaction } from '../../types/app';
import { PageBanner } from '../ui/PageBanner';
import { WatchLiveView } from './WatchLiveView';
import {
  MULTI_GUEST_DAILY_BOARD_MINUTES,
  MULTI_GUEST_MIN_SESSION_MINUTES,
  MULTI_GUEST_TERM_DAYS,
  DEPOSIT_REWARD_TIERS,
  multiGuestDailyEligibility,
  multiGuestMaturityDiamonds,
  multiGuestPackLocked,
  multiGuestRemainingDays,
  multiGuestTier,
} from '../../lib/depositPolicy';
import {
  DepositRecord,
  MultiGuestDailyClaim,
  MultiGuestRewardDoc,
  claimMultiGuestDailyReward,
  refundAllActiveDeposits,
  settleMultiGuestMaturity,
  subscribeDepositRecords,
  subscribeMultiGuestDailyClaims,
  subscribeMultiGuestReward,
  subscribeRewardProfile,
  takeMultiGuestReward,
} from '../../lib/firestoreService';

interface MultiGuestRewardViewProps {
  currentUser: UserProfile;
  transactions?: WalletTransaction[];
  onOpenLive?: () => void;
  onToast?: (title: string, desc?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const todayKey = () => new Date().toISOString().slice(0, 10);
const formatLakh = (n: number) => `${(n / 100000).toLocaleString('en-US')} লাখ`;

/**
 * Multi-Guest Broad Reward page (SP / Agent / User): 15-day pack, daily
 * Diamond claim (3h board + gift requirement) and 5% maturity.
 */
export const MultiGuestRewardView: React.FC<MultiGuestRewardViewProps> = ({
  currentUser,
  transactions = [],
  onOpenLive,
  onToast,
}) => {
  const [records, setRecords] = useState<DepositRecord[]>([]);
  const [lock, setLock] = useState<MultiGuestRewardDoc | null>(null);
  const [rewardProfile, setRewardProfile] = useState<RewardProfile | null>(null);
  const [claims, setClaims] = useState<MultiGuestDailyClaim[]>([]);
  const [busy, setBusy] = useState(false);
  const [showWatchLive, setShowWatchLive] = useState(false);
  const maintenanceRan = useRef(false);

  useEffect(() => subscribeDepositRecords(currentUser.uid, setRecords), [currentUser.uid]);
  useEffect(() => subscribeMultiGuestReward(currentUser.uid, setLock), [currentUser.uid]);
  useEffect(() => subscribeRewardProfile(currentUser.uid, setRewardProfile), [currentUser.uid]);
  useEffect(() => subscribeMultiGuestDailyClaims(currentUser.uid, setClaims), [currentUser.uid]);

  const active = records.filter((r) => !r.principalWithdrawn);
  const accumulated = active.reduce((sum, r) => sum + r.amount, 0);
  const tier = multiGuestTier(accumulated);

  const termEndsMs = lock?.termEndsAt?.getTime() ?? 0;
  const now = Date.now();
  const locked = multiGuestPackLocked(termEndsMs, now);
  const remainingDays = multiGuestRemainingDays(termEndsMs, now);

  const boardSeconds = Number(rewardProfile?.boardSeconds ?? 0);
  const boardMinutes = Math.floor(boardSeconds / 60);
  const giftProgress = Number(rewardProfile?.giftsSent ?? 0);
  const claimedToday = claims.some((c) => c.day === todayKey());

  const eligibility = useMemo(
    () =>
      multiGuestDailyEligibility({
        accumulatedDeposit: accumulated,
        boardMinutes,
        giftDiamondsReceived: giftProgress,
        qualifiedSessions: boardSeconds >= MULTI_GUEST_MIN_SESSION_MINUTES * 60 ? 1 : 0,
        alreadyClaimedToday: claimedToday,
      }),
    [accumulated, boardMinutes, giftProgress, boardSeconds, claimedToday]
  );

  const packRecord =
    records.find((r) => r.recordId === lock?.depositRecordId) ?? active[0] ?? null;

  // One-time housekeeping: refund legacy expired deposits and settle a
  // finished pack. Both are idempotent server-side.
  useEffect(() => {
    if (maintenanceRan.current || records.length === 0) return;
    maintenanceRan.current = true;
    void (async () => {
      if (!locked) {
        try {
          const res = await refundAllActiveDeposits(currentUser.uid, {
            termDays: 15,
            onlyExpiredWindow: true,
          });
          if (res.closedCount > 0) {
            onToast?.(
              'Legacy deposit refunded',
              `${res.totalRefundedCoins.toLocaleString()} Coins returned for ${res.closedCount} expired deposit(s).`,
              'info'
            );
          }
        } catch {
          /* best effort */
        }
      }
      if (termEndsMs > 0 && now >= termEndsMs) {
        const res = await settleMultiGuestMaturity(currentUser);
        if (res.diamonds > 0) {
          onToast?.('Maturity settled', `+${res.diamonds.toLocaleString()} Diamonds credited.`, 'success');
        }
      }
    })();
  }, [records.length, locked, termEndsMs, now, currentUser, onToast]);

  const handleTakePack = async (record: DepositRecord) => {
    setBusy(true);
    try {
      await takeMultiGuestReward(currentUser, record);
      onToast?.('Broad Reward started', `${MULTI_GUEST_TERM_DAYS}-day pack activated.`, 'success');
    } catch (err) {
      onToast?.('Broad Reward failed', err instanceof Error ? err.message : 'আবার চেষ্টা করুন।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleDailyClaim = async () => {
    if (!packRecord) {
      onToast?.('No deposit', 'Pack চালু করার জন্য একটি deposit দরকার।', 'warning');
      return;
    }
    setBusy(true);
    try {
      const res = await claimMultiGuestDailyReward(currentUser, packRecord);
      onToast?.('Daily claim successful', `+${res.claimDiamonds.toLocaleString()} Diamonds credited.`, 'success');
    } catch (err) {
      onToast?.('Claim failed', err instanceof Error ? err.message : 'শর্ত পূরণ হয়নি।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const boardPct = Math.min(100, Math.round((boardMinutes / MULTI_GUEST_DAILY_BOARD_MINUTES) * 100));
  const giftTarget = tier?.minGiftDiamonds ?? 0;
  const giftPct = giftTarget > 0 ? Math.min(100, Math.round((giftProgress / giftTarget) * 100)) : 0;
  const maturityDiamonds = packRecord ? multiGuestMaturityDiamonds(packRecord.amount) : 0;

  return (
    <div className="space-y-4">
      <PageBanner
        src="/multiguest-reward-banner.jpeg"
        alt="Multi-Guest Broad Reward — ১৫ দিনের মাবডার Reward"
      />

      {locked && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowWatchLive((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-400/20"
            >
              <Play className="h-3.5 w-3.5" />
              Watch Live
            </button>
          </div>

          {showWatchLive && (
            <WatchLiveView
              currentUser={currentUser}
              rewardProfile={rewardProfile}
              transactions={transactions}
              giftTarget={tier?.minGiftDiamonds ?? 300}
              onOpenLive={onOpenLive}
              onClose={() => setShowWatchLive(false)}
            />
          )}
        </>
      )}

      <section className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-5 space-y-3">
        <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-white">
          <Users className="h-5 w-5 text-emerald-400" />
          Multi-Guest Broad Reward
        </h2>
        <p className="text-xs leading-relaxed text-slate-300">
          মেয়াদ {MULTI_GUEST_TERM_DAYS} দিন · একসাথে একটাই প্যাক। প্রতিদিন multi-guest বোর্ডে{' '}
          {MULTI_GUEST_DAILY_BOARD_MINUTES / 60} ঘণ্টা (প্রতি সেশন অন্তত {MULTI_GUEST_MIN_SESSION_MINUTES}{' '}
          মিনিট) + tier-এর gift শর্ত পূরণ করে ডায়মন্ড ক্লেইম। মেয়াদ শেষে deposit + ৫% ডায়মন্ড।
        </p>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">আপনার জমা</p>
            <p className="font-mono text-xs font-bold text-white">{accumulated.toLocaleString()} 🪙</p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">আপনার tier</p>
            <p className="text-xs font-bold text-emerald-300">
              {tier ? `${formatLakh(tier.deposit)} · ${tier.claimDiamonds.toLocaleString()} 💎/দিন` : 'Tier হয়নি'}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">প্যাক স্ট্যাটাস</p>
            <p className="inline-flex items-center gap-1 text-xs font-bold text-white">
              {locked ? (
                <>
                  <Lock className="h-3 w-3 text-emerald-400" /> চলছে · {remainingDays} দিন বাকি
                </>
              ) : (
                'কোনো প্যাক চলছে না'
              )}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Maturity (deposit + ৫%)</p>
            <p className="font-mono text-xs font-bold text-amber-300">
              {maturityDiamonds.toLocaleString()} 💎
            </p>
          </div>
        </div>

        {locked && (
          <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2.5 text-[11px] text-emerald-200">
            ✅ একটি Broad Reward চলছে — {MULTI_GUEST_TERM_DAYS} দিন মেয়াদ শেষ না হওয়া পর্যন্ত নতুনটি নেওয়া যাবে না।
          </p>
        )}
        {!locked && active.length > 0 && (
          <button
            type="button"
            onClick={() => void handleTakePack(active[0])}
            disabled={busy || now < active[0].maturesAt}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
          >
            {busy
              ? '…'
              : now < active[0].maturesAt
                ? `মেয়াদ শেষ হলে প্যাক নিন (${Math.ceil((active[0].maturesAt - now) / 86400000)} দিন)`
                : `Broad Reward প্যাক নিন (${MULTI_GUEST_TERM_DAYS} দিন)`}
          </button>
        )}
        {!locked && active.length === 0 && (
          <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
            প্রথমে Wallet → Deposit থেকে deposit করুন, তারপর ১৫ দিন মেয়াদে প্যাক চালু করুন।
          </p>
        )}
      </section>

      {/* Daily progress */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Timer className="h-4 w-4 text-sky-400" />
          আজকের প্রোগ্রেস
        </h3>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">বোর্ড টাইম (টার্গেট {MULTI_GUEST_DAILY_BOARD_MINUTES} মিনিট)</span>
            <span className="font-mono text-white">{boardMinutes} মিনিট</span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div className="h-full bg-sky-500" style={{ width: `${boardPct}%` }} />
          </div>
          <p className="text-[10px] text-slate-500">
            শুধু {MULTI_GUEST_MIN_SESSION_MINUTES} মিনিট বা তার বেশি সেশনের বোর্ড টাইম গণনা হবে।
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Gift / Lucky (টার্গেট {giftTarget.toLocaleString()})</span>
            <span className="font-mono text-white">{giftProgress.toLocaleString()}</span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div className="h-full bg-amber-400" style={{ width: `${giftPct}%` }} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleDailyClaim()}
          disabled={busy || !locked || !eligibility.eligible}
          className="w-full h-11 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-sm font-bold text-white disabled:opacity-50"
        >
          {claimedToday
            ? 'আজ ক্লেইম হয়েছে'
            : eligibility.eligible
              ? `দৈনিক ক্লেইম (+${eligibility.claimDiamonds.toLocaleString()} 💎)`
              : 'শর্ত পূরণ হলে ক্লেইম করা যাবে'}
        </button>
        {!claimedToday && eligibility.missing.length > 0 && (
          <p className="text-[10.5px] text-slate-500">বাকি: {eligibility.missing.join(' · ')}</p>
        )}
      </section>

      {/* Tier table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Gift className="h-4 w-4 text-amber-400" />
          Diamond Claim Tiers
        </h3>
        {[...DEPOSIT_REWARD_TIERS].reverse().map((t) => (
          <div
            key={t.deposit}
            className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
              tier?.deposit === t.deposit
                ? 'border-emerald-500/40 bg-emerald-500/[0.08]'
                : 'border-white/[0.07] bg-white/[0.03]'
            }`}
          >
            <span className="text-[11px] text-slate-300">
              {formatLakh(t.deposit)} deposit · ≥{t.minGiftDiamonds.toLocaleString()} 💎 gift
            </span>
            <span className="font-mono text-xs font-black text-emerald-300">
              +{t.claimDiamonds.toLocaleString()} 💎
            </span>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          কীভাবে কাজ করে
        </h3>
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ২/৫/১০ লাখ deposit অনুযায়ী tier নির্ধারিত হয়।
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            প্রতিদিন {MULTI_GUEST_DAILY_BOARD_MINUTES} মিনিট বোর্ড + gift শর্ত পূরণে একবার ক্লেইম (ডুপ্লিকেট ব্লক)।
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ক্লেইম রেকর্ড সংরক্ষিত থাকে, তাই SP/Agent-এর ১০% কমিশন হিসাব করা যায়।
          </li>
          <li className="flex items-start gap-2">
            <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
            {MULTI_GUEST_TERM_DAYS} দিন শেষে deposit + ৫% ডায়মন্ড স্বয়ংক্রিয়ভাবে যোগ হয় (ডুপ্লিকেট settlement ব্লক)।
          </li>
        </ul>
      </section>
    </div>
  );
};
