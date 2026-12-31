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
 * sub-commission rates and the 10% maturity. Data comes from the existing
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
  const termRunning = reward !== null && (reward.termEndsAt?.getTime() ?? 0) > nowMs;
  // A Commission Reward is ACTIVE only while the agency still holds one of
  // the Deposit Tiers: no qualifying deposit, no active commission.
  const accumulatedDeposit = deposits
    .filter((d) => !d.principalWithdrawn)
    .reduce((sum, d) => sum + d.amount, 0);
  const hasDepositTier = role ? agencyTierLevel(role, accumulatedDeposit) > 0 : false;
  const termActive = termRunning && hasDepositTier;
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
      onToast?.('Commission Reward started', '30-day term started. You will earn commission every day.', 'success');
    } catch (err) {
      onToast?.('Could not start', err instanceof Error ? err.message : 'Please try again.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleMaturity = async () => {
    setBusy(true);
    try {
      const result = await claimCommissionRewardMaturity(currentUser);
      onToast?.('Maturity Reward received', `+${result.diamonds.toLocaleString()} Diamond added.`, 'success');
    } catch (err) {
      onToast?.('Could not claim', err instanceof Error ? err.message : 'Please try again.', 'warning');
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
        onToast?.('Nothing to Settle', 'No new commission inside the active 30-day window.', 'info');
      }
      const fresh = await fetchAgencyRewardShareStatus(currentUser);
      setStatus(fresh);
    } catch (err) {
      onToast?.('Settlement Failed', err instanceof Error ? err.message : 'Please try again.', 'error');
    } finally {
      setSettling(false);
    }
  };

  const tiers = role === 'SP' ? SP_DEPOSIT_TIERS : AGENT_DEPOSIT_TIERS;
  const formatLakh = (n: number) => `${(n / 100000).toLocaleString('en-US')}L`;

  return (
    <div className="space-y-4">
      <PageBanner
        src="/commission-reward-banner.jpeg"
        alt="Commission Reward - 30-day commission for SP and Agent"
      />

      <section className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-5 space-y-3">
        <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-[var(--text-primary)]">
          <Coins className="h-5 w-5 text-amber-400" />
          Commission Reward
        </h2>
        <p className="text-xs leading-relaxed text-slate-300">
          For SP and Agent only · term {AGENCY_DEPOSIT_TERM_DAYS} days. Only one Commission Reward can
          run at a time; at the end of the term the accumulated deposit earns{' '}
          {DEPOSIT_REWARD_PERCENT}% of the accumulated deposit in Diamonds.
        </p>
        {!role ? (
          <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
            This Reward is for SP and Agent accounts only.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Status</p>
              <p className={`text-xs font-bold ${hasDepositTier ? 'text-emerald-300' : 'text-amber-300'}`}>
                {hasDepositTier ? 'Deposit tier · Active' : 'Deposit required'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Days left</p>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {termActive ? `${daysLeft} day(s)` : status?.qualifies ? `${status.daysRemaining} day(s)` : '—'}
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
              {busy ? '…' : 'Start Commission Reward'}
            </button>
          )}
          {termActive && (
            <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-2.5 text-[11px] text-emerald-200">
              ✅ Active - commission accrues daily for up to 30 days. You cannot start another until this term ends.
            </p>
          )}
          {termRunning && !hasDepositTier && (
            <p className="rounded-xl border border-amber-400/25 bg-amber-400/[0.08] px-3 py-2.5 text-[11px] text-amber-200">
              ⏸ Paused - a Deposit Tier is required. Take any deposit tier (SP 8L+, Agent 6L+) to
              keep the Commission Reward active and receive shares.
            </p>
          )}
          {termEnded && reward?.status === 'ACTIVE' && (
            <button
              type="button"
              onClick={() => void handleMaturity()}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-[#04120D] disabled:opacity-50"
            >
              {busy ? '…' : `${AGENCY_DEPOSIT_TERM_DAYS}-day term ended - claim ${DEPOSIT_REWARD_PERCENT}% Diamond`}
            </button>
          )}
          {reward?.status === 'CLOSED' && (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
              This term's Reward has been paid. You can start again when a new Deposit tier is reached.
            </p>
          )}
        </div>
      </section>

      {role && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-3">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Percent className="h-4 w-4 text-emerald-400" />
            Daily Commission Earnings
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Total earned</p>
              <p className="font-mono text-xs font-bold text-emerald-300">
                {totalCommission.toLocaleString()} 💎
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Settled</p>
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
            30-day active window · duplicate settlement on the same day is blocked · sharing stops when the term ends.
          </p>

          {stories.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                Breakdown from members' rewards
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
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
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
          Daily commission starts once your accumulated deposit reaches a tier (from {formatLakh(tiers[0])}). Current tier level:{' '}
          <span className="font-bold text-[var(--text-primary)]">
            {status ? agencyTierLevel(role ?? 'SP', status.threshold) : 0} / {tiers.length}
          </span>
        </p>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#111420] p-4 space-y-2.5">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Percent className="h-4 w-4 text-emerald-400" />
          Daily commission
        </h3>
        {role === 'SP' ? (
          <>
            <Row label="From Agents' commission" value={`${agencySharePercent('SP', 'AGENT', tiers[0])}%`} />
            <Row label="From Hosts' Broad Reward claim" value={`${agencySharePercent('SP', 'HOST', tiers[0])}%`} />
          </>
        ) : (
          <Row label="From Hosts' Broad Reward claim" value={`${agencySharePercent('AGENT', 'HOST', tiers[0])}%`} />
        )}
        <p className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-500">
          <CalendarClock className="h-3.5 w-3.5" />
          Daily commission is credited to your Diamond Balance automatically. Duplicate settlement on the same day is blocked and sharing stops when the term ends.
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
