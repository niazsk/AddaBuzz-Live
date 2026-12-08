import React, { useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Coins, Percent } from 'lucide-react';
import { UserProfile } from '../../types/app';
import { PageBanner } from '../ui/PageBanner';
import {
  agencySharePercent,
  agencyTierLevel,
  AGENCY_DEPOSIT_TERM_DAYS,
  AGENT_DEPOSIT_TIERS,
  DEPOSIT_REWARD_PERCENT,
  SP_DEPOSIT_TIERS,
} from '../../lib/depositPolicy';
import {
  AgencyRewardShareStatus,
  fetchAgencyRewardShareStatus,
} from '../../lib/firestoreService';

interface CommissionRewardViewProps {
  currentUser: UserProfile;
}

/**
 * Commission Reward page (SP / Agent): 30-day term, deposit tiers, daily
 * sub-commission rates and the 5% maturity. Data comes from the existing
 * reward-share status helper - no new collection or rule.
 */
export const CommissionRewardView: React.FC<CommissionRewardViewProps> = ({ currentUser }) => {
  const [status, setStatus] = useState<AgencyRewardShareStatus | null>(null);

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
  }, [currentUser.uid]);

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
                {status?.qualifies ? `${status.daysRemaining} দিন` : '—'}
              </p>
            </div>
          </div>
        )}
      </section>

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
          প্রতিদিনের কমিশন স্বয়ংক্রিয়ভাবে Diamond Balance-এ যোগ হয়।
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
