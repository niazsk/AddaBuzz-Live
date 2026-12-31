import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, UserRound, Users } from 'lucide-react';
import { AgencyMemberRecord, UserProfile } from '../../types/app';
import { rewardDayKey } from '../../rewards/config';
import {
  AgencyRewardSharePayout,
  fetchDailyRewardEarning,
  subscribeAgencyMembers,
  subscribeAgencyRewardSharePayouts,
} from '../../lib/firestoreService';

interface RewardTrackingViewProps {
  currentUser: UserProfile | null;
}

/**
 * Live Reward tracking for agencies:
 *  - SP / Agent sees every Agent or Host under them,
 *  - whether that member claimed a Reward today (daily Reward Center claim),
 *  - the commission the member generated for this agency (rewardShares),
 *  - and the member's status: Taken / Not taken / Active.
 * Data comes from the existing collections (agencyMembers, rewardShares,
 * dailyRewardEarnings) - no new collection and no rules change.
 */
export const RewardTrackingView: React.FC<RewardTrackingViewProps> = ({ currentUser }) => {
  const [tab, setTab] = useState<'AGENT' | 'HOST'>('HOST');
  const [agents, setAgents] = useState<AgencyMemberRecord[]>([]);
  const [hosts, setHosts] = useState<AgencyMemberRecord[]>([]);
  const [payouts, setPayouts] = useState<AgencyRewardSharePayout[]>([]);
  const [earnings, setEarnings] = useState<Record<string, number>>({});

  const role = currentUser?.accountType;
  const canSee = role === 'SP' || role === 'AGENT';
  const today = rewardDayKey();

  useEffect(() => {
    if (!canSee || !currentUser) return;
    return subscribeAgencyMembers(currentUser.uid, 'AGENT', setAgents);
  }, [canSee, currentUser?.uid]);

  useEffect(() => {
    if (!canSee || !currentUser) return;
    return subscribeAgencyMembers(currentUser.uid, 'HOST', setHosts);
  }, [canSee, currentUser?.uid]);

  useEffect(() => {
    if (!canSee || !currentUser) return;
    return subscribeAgencyRewardSharePayouts(currentUser.uid, setPayouts);
  }, [canSee, currentUser?.uid]);

  const members = tab === 'AGENT' ? agents : hosts;
  const memberIds = useMemo(() => members.map((m) => m.memberUid), [members]);

  useEffect(() => {
    let cancelled = false;
    if (!memberIds.length) {
      setEarnings({});
      return;
    }
    void (async () => {
      const map: Record<string, number> = {};
      for (const uid of memberIds.slice(0, 50)) {
        try {
          const earning = await fetchDailyRewardEarning(uid, today);
          map[uid] = earning?.diamondReward ?? 0;
        } catch {
          map[uid] = 0;
        }
      }
      if (!cancelled) setEarnings(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [memberIds.join(','), today]);

  if (!canSee) return null;

  const lastShareBySource = new Map<string, AgencyRewardSharePayout>();
  for (const payout of payouts) {
    if (!lastShareBySource.has(payout.sourceUid)) lastShareBySource.set(payout.sourceUid, payout);
  }

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[#111420] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-white">
          <Trophy className="h-4 w-4 text-amber-400" />
          <span>Reward Tracking</span>
        </h2>
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] p-0.5">
          {(['AGENT', 'HOST'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors ${
                tab === key ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {key === 'AGENT' ? `Agent (${agents.length})` : `Host (${hosts.length})`}
            </button>
          ))}
        </div>
      </div>

      {members.length === 0 ? (
        <p className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-6 text-center text-[11px] text-slate-400">
          You have no {tab === 'AGENT' ? 'Agents' : 'Hosts'} yet.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {members.map((member) => {
            const diamond = earnings[member.memberUid] ?? 0;
            const share = lastShareBySource.get(member.memberUid);
            const taken = diamond > 0 || Boolean(share);
            return (
              <li
                key={member.id}
                className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5"
              >
                {tab === 'AGENT' ? (
                  <Users className="h-4 w-4 shrink-0 text-indigo-400" />
                ) : (
                  <UserRound className="h-4 w-4 shrink-0 text-rose-400" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {member.memberDisplayName || member.memberUsername || member.memberUid.slice(0, 8)}
                  </p>
                  <p className="truncate font-mono text-[10px] text-slate-400">
                    ID {member.memberPlatformId || '—'} · Daily Reward today: {diamond.toLocaleString()} 💎
                  </p>
                  {share && (
                    <p className="truncate text-[10px] text-amber-300">
                      Commission: {share.shareDiamond.toLocaleString()} 💎 · {share.day}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                    taken ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-400'
                  }`}
                >
                  {taken ? 'Taken' : 'Not taken'}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[10px] leading-relaxed text-slate-500">
        Taken = claimed a Reward today or commission came from this member. Not taken = no Reward
        claimed yet today.
      </p>
    </section>
  );
};
