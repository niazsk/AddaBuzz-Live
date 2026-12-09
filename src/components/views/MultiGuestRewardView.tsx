import React, { useEffect, useState } from 'react';
import { CalendarClock, Gift, Users } from 'lucide-react';
import { UserProfile } from '../../types/app';
import { PageBanner } from '../ui/PageBanner';
import {
  BOARD_MIN_MINUTES,
  DAILY_ACTIVE_REQUIRED_MS,
  DEPOSIT_REWARD_PERCENT,
  DEPOSIT_REWARD_TIERS,
  DEPOSIT_TERM_DAYS,
} from '../../lib/depositPolicy';
import { DepositRecord, MultiGuestRewardDoc, claimDepositReward, subscribeDepositRecords, subscribeMultiGuestReward, takeMultiGuestReward } from '../../lib/firestoreService';

interface MultiGuestRewardViewProps {
  currentUser: UserProfile;
  onToast?: (title: string, desc?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

/**
 * Multi-Guest Broad Reward page (SP / Agent / User): 15-day term, activity
 * conditions and the Diamond tier table. The user's deposit records come from
 * the existing vault subscription - no new collection or rule.
 */
export const MultiGuestRewardView: React.FC<MultiGuestRewardViewProps> = ({ currentUser, onToast }) => {
  const [records, setRecords] = useState<DepositRecord[]>([]);
  const [lock, setLock] = useState<MultiGuestRewardDoc | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeDepositRecords(currentUser.uid, setRecords);
  }, [currentUser.uid]);

  useEffect(() => subscribeMultiGuestReward(currentUser.uid, setLock), [currentUser.uid]);

  const active = records.filter((r) => !r.principalWithdrawn);
  const accumulated = active.reduce((sum, r) => sum + r.amount, 0);
  const activeMs = DAILY_ACTIVE_REQUIRED_MS;
  const formatLakh = (n: number) => `${(n / 100000).toLocaleString('en-US')} লাখ`;

  // A deposit qualifies once matured and not yet rewarded.
  const matured = records.filter(
    (r) => !r.principalWithdrawn && !r.rewardCredited && Date.now() >= r.maturesAt
  );
  const lockedUntil = lock?.termEndsAt?.getTime() ?? 0;
  const locked = lockedUntil > Date.now();

  const handleTake = async (record: DepositRecord) => {
    setBusy(true);
    try {
      await takeMultiGuestReward(currentUser, record);
      // Broad Reward claim now runs straight from the Reward page: the 5%
      // deposit reward is credited to the Diamond balance and the tier reward
      // is applied on top (both idempotent via their ledger receipts) — no
      // detour to the Wallet → Deposit tab needed anymore.
      const credited = await claimDepositReward(currentUser.uid, record.recordId);
      onToast?.(
        credited > 0 ? 'Broad Reward Claimed!' : 'Already Credited',
        credited > 0
          ? `+${credited.toLocaleString()} Diamonds added to your balance.`
          : 'This deposit reward has already been credited.',
        credited > 0 ? 'success' : 'info'
      );
    } catch (err) {
      onToast?.('Broad Reward failed', err instanceof Error ? err.message : 'আবার চেষ্টা করুন।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageBanner
        src="/multiguest-reward-banner.jpeg"
        alt="Multi-Guest Broad Reward — ১৫ দিনের মাবডার Reward"
      />

      <section className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-5 space-y-3">
        <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-white">
          <Users className="h-5 w-5 text-emerald-400" />
          Multi-Guest Broad Reward
        </h2>
        <p className="text-xs leading-relaxed text-slate-300">
          SP / Agent / User সবার জন্য · মেয়াদ {DEPOSIT_TERM_DAYS} দিন। মেয়াদ শেষে জমা হওয়া deposit-এর{' '}
          {DEPOSIT_REWARD_PERCENT}% Diamond Balance-এ যোগ হবে।
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">আপনার জমা</p>
            <p className="font-mono text-xs font-bold text-white">{accumulated.toLocaleString()} 🪙</p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">সক্রিয় deposit</p>
            <p className="text-xs font-bold text-white">{active.length} টি</p>
          </div>

          {/* Actions */}
          {locked && (
            <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2.5 text-[11px] text-emerald-200">
              ✅ একটি Broad Reward চলছে ({lock?.tierAmount.toLocaleString()} Diamond) — মেয়াদ শেষে নতুনটি নেওয়া যাবে।
            </p>
          )}
          {!locked && matured.length > 0 && (
            <button
              type="button"
              onClick={() => void handleTake(matured[0])}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
            >
              {busy ? '…' : 'Broad Reward নিন (১৫ দিন মেয়াদ)'}
            </button>
          )}
          {!locked && matured.length === 0 && (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
              ১৫ দিন পর matured deposit হলে এখান থেকে Broad Reward নিলে Diamond claim Reward থেকেই Wallet Balance-এ যোগ হবে।
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2.5">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <CalendarClock className="h-4 w-4 text-sky-400" />
          শর্ত ও করণীয়
        </h3>
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-300">
          <li>• কমপক্ষে {BOARD_MIN_MINUTES} মিনিট multi-guest video/audio বোর্ডে থাকুন।</li>
          <li>• ২৪ ঘণ্টায় কমপক্ষে {Math.round(activeMs / 3600000)} ঘণ্টা সক্রিয় থাকুন।</li>
          <li>• Gift / Lucky থেকে Diamond পান।</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Gift className="h-4 w-4 text-amber-400" />
          Diamond Claim Tiers
        </h3>
        {[...DEPOSIT_REWARD_TIERS].reverse().map((tier) => (
          <div
            key={tier.deposit}
            className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
          >
            <span className="text-[11px] text-slate-300">
              {formatLakh(tier.deposit)} deposit · ≥{tier.minGiftDiamonds.toLocaleString()} 💎 gift
            </span>
            <span className="font-mono text-xs font-black text-emerald-300">
              +{tier.claimDiamonds.toLocaleString()} 💎
            </span>
          </div>
        ))}
        <p className="text-[10.5px] leading-relaxed text-slate-500">
          Broad Reward নিলে (১৫ দিন মেয়াদের শেষে) Diamond Balance-এ credit হয় এবং tier claim হয়।
          মেয়াদ শেষ না হওয়া পর্যন্ত একটির বেশি Reward নেওয়া যাবে না।
        </p>
      </section>
    </div>
  );
};
