import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, Coins, Gem, CalendarDays, RefreshCw, CheckCircle2 } from 'lucide-react';
import { UserProfile } from '../../types/app';
import {
  fetchAgencyRewardShareStatus,
  settleAgencyDailyRewardShares,
  subscribeAgencyRewardSharePayouts,
  AgencyRewardShareStatus,
  AgencyRewardSharePayout,
  AgencyRewardShareSettlement,
} from '../../lib/firestoreService';

interface AgencyRewardViewProps {
  currentUser: UserProfile;
  onBack: () => void;
  onToast?: (title: string, desc?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AgencyRewardView: React.FC<AgencyRewardViewProps> = ({
  currentUser,
  onBack,
  onToast,
}) => {
  const [status, setStatus] = useState<AgencyRewardShareStatus | null>(null);
  const [payouts, setPayouts] = useState<AgencyRewardSharePayout[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const s = await fetchAgencyRewardShareStatus(currentUser);
      setStatus(s);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
    const unsub = subscribeAgencyRewardSharePayouts(currentUser.uid, setPayouts);
    return () => unsub();
  }, [currentUser.uid]);

  const handleSettle = async () => {
    setBusy(true);
    try {
      const result: AgencyRewardShareSettlement = await settleAgencyDailyRewardShares(currentUser);
      if (result.settled) {
        const parts: string[] = [];
        if (result.paidCoins > 0) parts.push(`+${result.paidCoins.toLocaleString()} Coins`);
        if (result.paidDiamonds > 0) parts.push(`+${result.paidDiamonds.toLocaleString()} Diamonds`);
        onToast?.(
          'Agency Reward Settled',
          `${parts.join(' · ')} from ${result.payoutCount} member share${result.payoutCount === 1 ? '' : 's'}.`,
          'success'
        );
      } else {
        onToast?.('Nothing to settle', result.reason, 'info');
      }
      await loadStatus();
    } catch (err) {
      onToast?.(
        'Settle failed',
        err instanceof Error ? err.message : 'Unable to settle agency rewards.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const roleLabel =
    status?.role === 'SP' ? 'SP' : status?.role === 'AGENT' ? 'Agent' : 'Not eligible';

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-[var(--bg-surface)]/0.08] hover:bg-[var(--bg-surface)]/0.15] border border-white/10 flex items-center justify-center text-white transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display text-lg font-bold text-white">Agency Reward (15-Day Deposit)</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            10% of member rewards shared over 15 days when a qualifying deposit exists.
          </p>
        </div>
      </div>

      {/* Status card */}
      <div className="rounded-3xl bg-gradient-to-br from-violet-500/15 via-[#111420] to-[#111420] border border-violet-500/25 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-bold text-violet-300 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Your Role</span>
          </span>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300">
            {roleLabel}
          </span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400">Loading status…</p>
        ) : status?.role ? (
          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Qualifying deposit threshold</span>
              <span className="font-mono text-white">{status.threshold.toLocaleString()} Coins</span>
            </div>
            <div className="flex justify-between">
              <span>Qualifies</span>
              <span className={status.qualifies ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                {status.qualifies ? 'Yes' : 'No'}
              </span>
            </div>
            {status.qualifies && (
              <>
                <div className="flex justify-between">
                  <span>Window start</span>
                  <span className="font-mono text-slate-200">
                    {new Date(status.windowStartMs).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Window end</span>
                  <span className="font-mono text-slate-200">
                    {new Date(status.windowEndMs).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Days remaining</span>
                  <span className="font-mono text-amber-300 font-bold">{status.daysRemaining}</span>
                </div>
              </>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Only SPs and Agents with a qualifying 30-day deposit can earn agency rewards.
          </p>
        )}

        {status?.qualifies && (
          <button
            type="button"
            onClick={() => void handleSettle()}
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Settling…' : 'Settle Daily Rewards'}
          </button>
        )}
      </div>

      {/* Recent payouts */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-white">Recent Agency Payouts</h2>
        {payouts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No agency payouts yet.</p>
        ) : (
          <div className="rounded-2xl bg-[#111420] border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium text-slate-400">
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Coins</th>
                    <th className="py-3 px-4 text-right">Diamonds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {payouts.slice(0, 20).map((p) => (
                    <tr key={p.shareId} className="hover:bg-[var(--bg-surface)]/0.02]">
                      <td className="py-2.5 px-4 text-slate-400 font-mono">{p.day}</td>
                      <td className="py-2.5 px-4 text-slate-100">
                        {p.sourceDisplayName || p.sourceUsername}
                      </td>
                      <td className="py-2.5 px-4 text-slate-300">{p.sourceRole}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-amber-300">
                        +{p.shareCoin.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-sky-300">
                        +{p.shareDiamond.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
