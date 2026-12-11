import React, { useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Coins, Percent } from 'lucide-react';
import { UserProfile } from '../../types/app';
import { PageBanner } from '../ui/PageBanner';
import type { DepositRecord } from '../../lib/firestoreService';
import {
  agencySharePercent,
  agencyTierLevel,
  AGENCY_DEPOSIT_TERM_DAYS,
  AGENT_DEPOSIT_TIERS,
  DEPOSIT_REWARD_PERCENT,
  SP_DEPOSIT_TIERS,
} from '../../lib/depositPolicy';
import {
  AgencyRewardSharePayout,
  AgencyRewardShareStatus,
  CommissionRewardDoc,
  claimCommissionRewardMaturity,
  fetchAgencyRewardShareStatus,
  settleAgencyDailyRewardShares,
  startCommissionReward,
  subscribeAgencyCommissionStories,
  subscribeAgencyRewardSharePayouts,
  subscribeCommissionReward,
  subscribeDepositRecords,
} from '../../lib/firestoreService';
import type { AgencyCommissionStoryRecord } from '../../types/app';

interface CommissionRewardViewProps {
  currentUser: UserProfile;
  onToast?: (title: string, desc?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

/**
 * Commission Reward page (SP / Agent): 30-day term, deposit tiers, daily
 * sub-commission rates and the 5% maturity. Data comes from the existing
 * reward-share status helper - no new collection or rule.
 */
export const CommissionRewardView: React.FC<CommissionRewardViewProps> = ({ currentUser, onToast }) => {
  const [status, setStatus] = useState<AgencyRewardShareStatus | null>(null);
  const [reward, setReward] = useState<CommissionRewardDoc | null>(null);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [hostStories, setHostStories] = useState<AgencyCommissionStoryRecord[]>([]);
  const [agentStories, setAgentStories] = useState<AgencyCommissionStoryRecord[]>([]);
  const [payouts, setPayouts] = useState<AgencyRewardSharePayout[]>([]);
  const [busy, setBusy] = useState(false);
  const [settling, setSettling] = useState(false);

  const role =
    currentUser.accountType === 'SP'
      ? ('SP' as const)
      : currentUser.accountType === 'AGENT'
        ? ('AGENT' as const)
        : null;

  useEffect(() => {
    if (!role) return;
    void fetchAgencyRewardShareStatus(currentUser)
      .then(setStatus)
      .catch(() => setStatus(null));
  }, [currentUser.uid, role]);

  useEffect(() => {
    if (!role) return;
    return subscribeCommissionReward(currentUser.uid, setReward);
  }, [currentUser.uid, role]);

  useEffect(() => {
    if (!role) return;
    return subscribeDepositRecords(currentUser.uid, setDeposits);
  }, [currentUser.uid, role]);

  useEffect(() => {
    if (!role) return;
    const unsubPayouts = subscribeAgencyRewardSharePayouts(currentUser.uid, setPayouts);
    const unsubHost = subscribeAgencyCommissionStories(currentUser.uid, 'HOST', setHostStories);
    let unsubAgent = () => undefined;
    if (role === 'SP') {
      unsubAgent = subscribeAgencyCommissionStories(currentUser.uid, 'AGENT', setAgentStories);
    }
    return () => {
      unsubPayouts();
      unsubHost();
      unsubAgent();
    };
  }, [currentUser.uid, role]);

  const stories = role === 'SP' ? [...hostStories, ...agentStories] : hostStories;

  const nowMs = Date.now();
  const termActive = reward !== null && (reward.termEndsAt?.getTime() ?? 0) > nowMs;
  const termEnded = reward !== null && (reward.termEndsAt?.getTime() ?? 0) <= nowMs;
  const daysLeft = termActive
    ? Math.max(0, Math.ceil(((reward?.termEndsAt?.getTime() ?? 0) - nowMs) / (24 * 60 * 60 * 1000)))
    : 0;
  const totalCommission = stories.reduce((sum, s) => sum + s.commissionAmount, 0);
  const totalPayoutDiamond = payouts.reduce((sum, p) => sum + p.shareDiamond, 0);

  const handleStart = async () => {
    setBusy(true);
    try {
      await startCommissionReward(currentUser, deposits);
      onToast?.('Commission Reward শুরু হয়েছে', '৩০ দিনের মেয়াদ শুরু — এখন থেকে প্রতিদিন কমিশন পাবেন।', 'success');
    } catch (err) {
      onToast?.('শুরু করা গেল না', err instanceof Error ? err.message : 'আবার চেষ্টা করুন।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleMaturity = async () => {
    setBusy(true);
    try {
      const result = await claimCommissionRewardMaturity(currentUser);
      onToast?.('Maturity Reward পাওয়া গেল', `+${result.diamonds.toLocaleString()} Diamond যোগ হয়েছে।`, 'success');
    } catch (err) {
      onToast?.('Claim করা গেল না', err instanceof Error ? err.message : 'আবার চেষ্টা করুন।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleSettle = async () => {
    if (!role) return;
    setSettling(true);
    try {
      const result = await settleAgencyDailyRewardShares(currentUser);
      if (result.payoutCount > 0) {
        onToast?.(
          'Commission Settled',
          `${result.payoutCount} payout(s): +${result.paidDiamonds.toLocaleString()} 💎`,
          'success'
        );
      } else {
        onToast?.('Nothing to Settle', '৩০ দিনের সক্রিয় উইন্ডোতে নতুন কমিশন নেই।', 'info');
      }
      const fresh = await fetchAgencyRewardShareStatus(currentUser);
      setStatus(fresh);
    } catch (err) {
      onToast?.('Settlement Failed', err instanceof Error ? err.message : 'আবার চেষ্টা করুন।', 'error');
    } finally {
      setSettling(false);
    }
  };

  const tiers = role === 'SP' ? SP_DEPOSIT_TIERS : AGENT_DEPOSIT_TIERS;
  const formatLakh = (n: number) => `${(n / 100000).toLocaleString('en-US')} লাখ`;

  return (
    <div className="space-y-4">
      <PageBanner
        src="/commission-reward-banner.jpeg"
        alt="Commission Reward — SP ও Agent-এর ৩০ দিনের কমিশন Reward"
      />

      <section className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-5 space-y-3">
        <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-white">
          <Coins className="h-5 w-5 text-amber-400" />
          Commission Reward
        </h2>
        <p className="text-xs leading-relaxed text-slate-300">
          শুধু SP ও Agent-এর জন্য · মেয়াদ {AGENCY_DEPOSIT_TERM_DAYS} দিন। মেয়াদ শেষ না হওয়া পর্যন্ত
          একটির বেশি Commission Reward নেওয়া যাবে না; মেয়াদ শেষে জমা হওয়া deposit-এর{' '}
          {DEPOSIT_REWARD_PERCENT}% Diamond Balance-এ যোগ হবে।
        </p>
        {!role ? (
          <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
            এই Reward শুধু SP ও Agent অ্যাকাউন্টের জন্য।
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">স্ট্যাটাস</p>
              <p className={`text-xs font-bold ${status?.qualifies ? 'text-emerald-300' : 'text-slate-300'}`}>
                {status?.qualifies ? 'Eligible · Active' : 'Not eligible yet'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">মেয়াদ বাকি</p>
              <p className="text-xs font-bold text-white">
                {termActive ? `${daysLeft} দিন` : status?.qualifies ? `${status.daysRemaining} দিন` : '—'}
              </p>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2">
          {!reward && (
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-sm font-bold text-[#111420] disabled:opacity-50"
            >
              {busy ? '…' : 'Commission Reward শুরু করুন'}
            </button>
          )}
          {termActive && (
            <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2.5 text-[11px] text-emerald-200">
              ✅ চালু আছে — ৩০ দিন পর্যন্ত প্রতিদিন কমিশন যোগ হবে। মেয়াদ শেষ হওয়ার পর্যন্ত আরেকটি নেওয়া যাবে না।
            </p>
          )}
          {termEnded && reward?.status === 'ACTIVE' && (
            <button
              type="button"
              onClick={() => void handleMaturity()}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
            >
              {busy ? '…' : '৩০ দিনের মেয়াদ শেষ — ৫% Diamond নিন'}
            </button>
          )}
          {reward?.status === 'CLOSED' && (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
              এই মেয়াদের Reward পাওয়া হয়েছে। নতুন Deposit টিয়ারে পৌঁছালে আবার শুরু করা যাবে।
            </p>
          )}
        </div>
      </section>

      {role && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-3">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
            <Percent className="h-4 w-4 text-emerald-400" />
            ১০% Commission Reward
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">মোট অর্জিত</p>
              <p className="font-mono text-xs font-bold text-emerald-300">
                {totalCommission.toLocaleString()} 💎
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">সেটেল হয়েছে</p>
              <p className="font-mono text-xs font-bold text-amber-300">
                {totalPayoutDiamond.toLocaleString()} 💎
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSettle()}
            disabled={settling || !status?.qualifies}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
          >
            {settling ? '…' : 'Settle Now'}
          </button>
          <p className="text-[10.5px] text-slate-500">
            ৩০ দিনের সক্রিয় উইন্ডো · একই দিনে ডুপ্লিকেট সেটেলমেন্ট ব্লক · মেয়াদ শেষে শেয়ারিং বন্ধ।
          </p>

          {stories.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                অধীনস্থদের Reward থেকে ব্রেকডাউন
              </p>
              {stories.slice(0, 5).map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-slate-300">
                    @{s.memberUsername} · {s.memberType} · {s.dateKey}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-emerald-400">
                    +{s.commissionAmount.toLocaleString()} 💎
                  </span>
                </div>
              ))}
            </div>
          )}

          {payouts.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Settlement History</p>
              {payouts.slice(0, 5).map((p) => (
                <div key={p.shareId} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-slate-300">
                    @{p.sourceUsername} · {p.sourceRole} · {p.day}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-amber-300">
                    +{p.shareDiamond.toLocaleString()} 💎
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <BadgeCheck className="h-4 w-4 text-amber-400" />
          {role === 'AGENT' ? 'Agent' : 'SP'} Deposit Tiers
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {tiers.map((tier) => (
            <span
              key={tier}
              className="rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-2.5 py-1 text-[10.5px] font-bold text-amber-200"
            >
              {formatLakh(tier)}
            </span>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          জমা হওয়া deposit টিয়ারে পৌঁছালে ({formatLakh(tiers[0])} থেকে শুরু) প্রতিদিনের কমিশন
          চালু হয়। বর্তমান টিয়ার লেভেল:{' '}
          <span className="font-bold text-white">
            {status ? agencyTierLevel(role ?? 'SP', status.threshold) : 0} / {tiers.length}
          </span>
        </p>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2.5">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Percent className="h-4 w-4 text-emerald-400" />
          প্রতিদিনের কমিশন
        </h3>
        {role === 'SP' ? (
          <>
            <Row label="Agent-এর Commission থেকে" value={`${agencySharePercent('SP', 'AGENT', tiers[0])}%`} />
            <Row label="Host-এর Broad Reward claim থেকে" value={`${agencySharePercent('SP', 'HOST', tiers[0])}%`} />
          </>
        ) : (
          <Row label="Host-এর Broad Reward claim থেকে" value={`${agencySharePercent('AGENT', 'HOST', tiers[0])}%`} />
        )}
        <p className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-500">
          <CalendarClock className="h-3.5 w-3.5" />
          প্রতিদিনের কমিশন স্বয়ংক্রিয়ভাবে Diamond Balance-এ যোগ হয়। একই দিনে ডুপ্লিকেট সেটেলমেন্ট ব্লক, মেয়াদ শেষে শেয়ারিং বন্ধ।
        </p>
      </section>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
    <span className="text-[11px] text-slate-300">{label}</span>
    <span className="font-mono text-xs font-black text-emerald-300">{value}</span>
  </div>
);
