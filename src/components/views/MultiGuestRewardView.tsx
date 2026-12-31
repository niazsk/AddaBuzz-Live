import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2, Gift, Lock, Play, Sparkles, Timer, Users } from 'lucide-react';
import { RewardProfile, UserProfile, WalletTransaction } from '../../types/app';
import { PageBanner } from '../ui/PageBanner';
import { WatchLiveView } from './WatchLiveView';
import {
  MULTI_GUEST_DAILY_BOARD_MINUTES,
  MULTI_GUEST_MIN_SESSION_MINUTES,
  MULTI_GUEST_TERM_DAYS,
  DEPOSIT_REWARD_PERCENT,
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
  fetchTodayGiftDiamonds,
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
const formatLakh = (n: number) => `${(n / 100000).toLocaleString('en-US')}L`;

/**
 * Multi-Guest Broad Reward page (SP / Agent / User): 15-day pack, daily
 * Diamond claim (3h board + gift requirement) and 10% maturity.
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
  const [giftDiamonds, setGiftDiamonds] = useState(0);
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
  const claimedToday = claims.some((c) => c.day === todayKey());

  // Gift progress is the same metric the claim verifies: DIAMOND gift credits
  // received today (not the raw number of gifts sent).
  useEffect(() => {
    let alive = true;
    void fetchTodayGiftDiamonds(currentUser.uid)
      .then((sum) => {
        if (alive) setGiftDiamonds(sum);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [currentUser.uid, claims]);

  const giftProgress = giftDiamonds;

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
          if (res.failures.length > 0) {
            onToast?.(
              'Deposit refund issue',
              `${res.failures.length} deposit(s) could not be refunded: ${res.failures[0]}`,
              'warning'
            );
          }
        } catch (err) {
          onToast?.(
            'Deposit refund failed',
            err instanceof Error ? err.message : 'Please try again.',
            'warning'
          );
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
      onToast?.('Broad Reward failed', err instanceof Error ? err.message : 'Please try again.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleDailyClaim = async () => {
    if (!packRecord) {
      onToast?.('No deposit', 'You need a deposit before starting a pack.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const res = await claimMultiGuestDailyReward(currentUser, packRecord);
      onToast?.('Daily claim successful', `+${res.claimDiamonds.toLocaleString()} Diamonds credited.`, 'success');
    } catch (err) {
      onToast?.('Claim failed', err instanceof Error ? err.message : 'Conditions are not met yet.', 'warning');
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
        alt="Multi-Guest Broad Reward - 15-day member reward"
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
          Term {MULTI_GUEST_TERM_DAYS} days, one pack at a time. Stay{' '}
          {MULTI_GUEST_DAILY_BOARD_MINUTES / 60} hours on a multi-guest board each day (each session at
          least {MULTI_GUEST_MIN_SESSION_MINUTES} minutes) and meet the tier gift requirement to claim
          Diamonds. At the end of the term the deposit matures with a {DEPOSIT_REWARD_PERCENT} percent Diamond bonus.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Your deposit</p>
            <p className="font-mono text-xs font-bold text-white">{accumulated.toLocaleString()} 🪙</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Your tier</p>
            <p className="text-xs font-bold text-emerald-300">
              {tier ? `${formatLakh(tier.deposit)} · ${tier.claimDiamonds.toLocaleString()} 💎/day` : 'No tier yet'}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Pack status</p>
            <p className="inline-flex items-center gap-1 text-xs font-bold text-white">
              {locked ? (
                <>
                  <Lock className="h-3 w-3 text-emerald-400" /> Active · {remainingDays} day(s) left
                </>
              ) : (
                'No active pack'
              )}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Maturity (deposit + {DEPOSIT_REWARD_PERCENT})</p>
            <p className="font-mono text-xs font-bold text-amber-300">
              {maturityDiamonds.toLocaleString()} 💎
            </p>
          </div>
        </div>

        {locked && (
          <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2.5 text-[11px] text-emerald-200">
            ✅ A Broad Reward is running. You cannot start another until the {MULTI_GUEST_TERM_DAYS}-day term ends.
          </p>
        )}
        {!locked && active.length > 0 && (
          <button
            type="button"
            onClick={() => void handleTakePack(active[0])}
            disabled={busy}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
          >
            {busy ? '…' : `Start Broad Reward pack (${MULTI_GUEST_TERM_DAYS} days)`}
          </button>
        )}
        {!locked && active.length === 0 && (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04 px-3 py-2.5 text-[11px] text-slate-400">
            Deposit first from Wallet → Deposit, then start the 15-day pack here.
          </p>
        )}
      </section>

      {/* Daily progress */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[#111420] p-4 space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Timer className="h-4 w-4 text-sky-400" />
          Today's progress
        </h3>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Board time (target {MULTI_GUEST_DAILY_BOARD_MINUTES} min)</span>
            <span className="font-mono text-white">{boardMinutes} min</span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div className="h-full bg-sky-500" style={{ width: `${boardPct}%` }} />
          </div>
          <p className="text-[10px] text-slate-500">
            Only sessions of at least {MULTI_GUEST_MIN_SESSION_MINUTES} minutes count toward board time.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Gift / Lucky (target {giftTarget.toLocaleString()})</span>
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
            ? 'Already claimed today'
            : eligibility.eligible
              ? `Claim today (+${eligibility.claimDiamonds.toLocaleString()} 💎)`
              : 'Claim unlocks when conditions are met'}
        </button>
        {!claimedToday && !locked && eligibility.eligible && (
          <p className="text-[10.5px] text-amber-300/90">
            Start a 15-day Broad Reward pack above to unlock daily claims.
          </p>
        )}
        {!claimedToday && eligibility.missing.length > 0 && (
          <p className="text-[10.5px] text-slate-500">Missing: {eligibility.missing.join(' · ')}</p>
        )}
      </section>

      {/* Tier table */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[#111420] p-4 space-y-2">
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
                : 'border-white/[0.07] bg-[var(--bg-surface)]/0.03'
            }`}
          >
            <span className="text-[11px] text-slate-300">
              {formatLakh(t.deposit)} deposit · {t.minGiftDiamonds.toLocaleString()} 💎 gift
            </span>
            <span className="font-mono text-xs font-black text-emerald-300">
              +{t.claimDiamonds.toLocaleString()} 💎
            </span>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[#111420] p-4 space-y-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          How it works
        </h3>
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            Your tier is set by your deposit: 2L, 5L or 10L.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            One claim per day after {MULTI_GUEST_DAILY_BOARD_MINUTES} board minutes plus the gift requirement (duplicates blocked).
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            Claim records are saved so SP/Agent commission can be calculated.
          </li>
          <li className="flex items-start gap-2">
            <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
            After {MULTI_GUEST_TERM_DAYS} days the deposit matures with a {DEPOSIT_REWARD_PERCENT} Diamond bonus, credited automatically (duplicate settlement blocked).
          </li>
        </ul>
      </section>
    </div>
  );
};
