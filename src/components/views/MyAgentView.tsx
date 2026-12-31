import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Users,
  Search,
  BadgeCheck,
  CheckCircle2,
  Send,
  AlertCircle,
} from 'lucide-react';
import { UserProfile } from '../../types/app';
import {
  fetchUserProfile,
  updateOwnProfile,
  fetchAgencyBinding,
} from '../../lib/firestoreService';
import {
  isUserDirectoryIssue,
  lookupUserByQuery,
  UserDirectoryAuthError,
} from '../../lib/userDirectoryService';
import { Avatar } from '../ui/Avatar';
import { RewardTrackingView } from './RewardTrackingView';

interface MyAgentViewProps {
  currentUser: UserProfile | null;
  users: UserProfile[];
  onBack: () => void;
  onToast?: (
    title: string,
    desc?: string,
    tone?: 'info' | 'success' | 'warning' | 'error'
  ) => void;
}

export const MyAgentView: React.FC<MyAgentViewProps> = ({
  currentUser,
  users,
  onBack,
  onToast,
}) => {
  const [agentId, setAgentId] = useState('');
  const [resolvedAgent, setResolvedAgent] = useState<UserProfile | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The agency this user is bound TO (their own superAgentUid/hostAgencyUid),
  // not the users who are bound under them.
  const [boundAgency, setBoundAgency] = useState<UserProfile | null>(null);
  const [boundAgencyUid, setBoundAgencyUid] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!currentUser) {
      setBoundAgency(null);
      setBoundAgencyUid('');
      return;
    }
    let alive = true;
    (async () => {
      try {
        const binding = await fetchAgencyBinding(currentUser.uid);
        const agencyUid = binding.superAgentUid || binding.hostAgencyUid;
        if (!agencyUid) {
          if (alive) {
            setBoundAgency(null);
            setBoundAgencyUid('');
          }
          return;
        }
        // Firestore is the source of truth: boundAgencyUid always resolves,
        // even when the directory replica lags behind.
        const profile = await fetchUserProfile(agencyUid).catch(() => null);
        if (alive) {
          setBoundAgencyUid(agencyUid);
          setBoundAgency(profile);
        }
      } catch {
        if (alive) {
          setBoundAgency(null);
          setBoundAgencyUid('');
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [currentUser?.uid, refreshKey]);

  const currentAgent = boundAgency;

  const alreadyBound = boundAgencyUid
    ? boundAgency
      ? `You are already bound to @${boundAgency.username} (ID: ${boundAgency.platformId}). ` +
        'Remove the current binding before adding a new one.'
      : `You are already bound to agency ${boundAgencyUid}. ` +
        'Remove the current binding before adding a new one.'
    : '';

  const resolveAgent = async (idOrUsername: string) => {
    const q = idOrUsername.trim().replace(/^@+/, '');
    if (!q) {
      setResolvedAgent(null);
      setError(null);
      return;
    }
    try {
      // Platform ID / @username lookup from the directory. The query is never
      // treated as a Firestore UID: platform IDs are not document ids.
      let profile = await lookupUserByQuery(q);
      if (profile) {
        // The replica can lag (freshly promoted SP/Agent): re-check the
        // Firestore profile, which is the source of truth.
        const fresh = await fetchUserProfile(profile.uid).catch(() => null);
        if (fresh) profile = fresh;
      } else {
        // Directory miss - fall back to the locally loaded user slice.
        const ql = q.toLowerCase();
        const local = users.find(
          (u) => u.platformId?.toLowerCase() === ql || u.username?.toLowerCase() === ql
        );
        if (local) {
          profile = (await fetchUserProfile(local.uid).catch(() => null)) ?? local;
        }
      }
      if (!profile) {
        setResolvedAgent(null);
        setError('Agent not found with this ID or username.');
        return;
      }
      if (profile.accountType !== 'AGENT' && profile.accountType !== 'SP') {
        setResolvedAgent(null);
        setError('This user is not an SP or Agent. A Host can only join an SP or Agent.');
        return;
      }
      // Single-Binding Lock: if user is already bound to another SP/Agent,
      // prevent adding a new one until the current binding is removed.
      if (alreadyBound) {
        setResolvedAgent(null);
        setError(alreadyBound);
        return;
      }
      setResolvedAgent(profile);
      setError(null);
    } catch (err) {
      // Distinguish common failure modes for a clearer user message.
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof UserDirectoryAuthError) {
        setError(err.message);
      } else if (isUserDirectoryIssue(err)) {
        setError(
          'User directory is unavailable right now. Please check your connection and try again.'
        );
      } else if (msg.includes('permission') || msg.includes('Permission')) {
        setError(
          'Permission denied to look up this agent. Verify your email is verified and you have access.'
        );
      } else if (msg.includes('not found') || msg.includes('Not Found')) {
        setError('Agent not found with this ID or username.');
      } else if (msg.includes('network') || msg.includes('Network')) {
        setError('Network problem while looking up the agent. Please try again later.');
      } else if (msg.includes('quota') || msg.includes('Quota')) {
        setError('Server quota reached. Please try again in a moment.');
      } else {
        setError('Could not look up this agent. ' + msg);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast?.('Sign in required', 'Please sign in to set your agent.', 'warning');
      return;
    }
    if (!resolvedAgent) {
      onToast?.('Select Agent', 'Please look up and select a valid Agent, SP or Host.', 'warning');
      return;
    }

    if (alreadyBound) {
      onToast?.(
        'Binding Blocked',
        alreadyBound,
        'error'
      );
      setIsSubmitting(false);
      return;
    }
    if (currentUser.accountType !== 'USER') {
      onToast?.(
        'Not Allowed',
        'Only User accounts can add a Host agency. Agent/SP accounts are managed by Promote/Demote.',
        'error'
      );
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      // Entering an SP/Agent ID makes this user their Host (accountType stays USER).
      await updateOwnProfile(currentUser.uid, {
        superAgentUid: resolvedAgent.uid,
        hostAgencyUid: resolvedAgent.uid,
        isHost: true,
      });
      setBoundAgency(resolvedAgent);
      setRefreshKey((k) => k + 1);
      onToast?.(
        'Host Added',
        `You are now a Host under @${resolvedAgent.username}.`,
        'success'
      );
      setAgentId('');
      setResolvedAgent(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set agent.');
      onToast?.(
        'Failed to set agent',
        err instanceof Error ? err.message : 'Could not complete the request.',
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearAgent = async () => {
    if (!currentUser) return;
    try {
      await updateOwnProfile(currentUser.uid, {
        superAgentUid: '',
        hostAgencyUid: '',
        isHost: false,
      });
      setBoundAgency(null);
      setRefreshKey((k) => k + 1);
      setResolvedAgent(null);
      setError(null);
      onToast?.('Agent Removed', 'Your agent/host has been removed.', 'success');
    } catch (err) {
      onToast?.(
        'Remove Failed',
        err instanceof Error ? err.message : 'Could not remove agent.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to profile"
          className="w-9 h-9 rounded-full bg-[var(--bg-surface)]/0.08] hover:bg-white/[0.15] border border-white/10 flex items-center justify-center text-white transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-fuchsia-400" />
          <h1 className="font-display text-lg font-bold text-white">My Agency</h1>
        </div>
      </div>

      {/* Live Reward tracking for SP/Agent */}
      <RewardTrackingView currentUser={currentUser} />

      {/* Current agent info */}
      {currentAgent && (
        <div className="rounded-3xl bg-emerald-500/10 border border-emerald-500/20 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-emerald-400" />
              <span>Your Current Agent</span>
            </span>
            <button
              type="button"
              onClick={clearAgent}
              className="text-xs text-rose-400 hover:text-rose-300 underline underline-offset-2"
            >
              Remove
            </button>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0B0D14] border border-white/[0.06]">
            <Avatar
              name={currentAgent.displayName}
              src={currentAgent.avatarUrl}
              color={currentAgent.avatarColor}
              size="md"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {currentAgent.displayName}
              </p>
              <p className="text-xs text-slate-400 font-mono">
                ID: {currentAgent.platformId} • @{currentAgent.username}
              </p>
              <span className="text-[9px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-500/20 text-emerald-300">
                {currentAgent.accountType === 'SP' ? 'SP' : currentAgent.accountType === 'AGENT' ? 'Agent' : 'Host'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Add new agent */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-[#111420] border border-white/[0.08] p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
          <Search className="w-4 h-4 text-fuchsia-400" />
          <span>Set Your Agent / SP / Host</span>
        </h2>

        <div className="space-y-2">
          <label className="text-xs text-slate-400 font-medium block">
            Agent ID or Username
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={agentId}
              onChange={(e) => {
                setAgentId(e.target.value);
                setResolvedAgent(null);
                setError(null);
              }}
              onBlur={() => resolveAgent(agentId)}
              placeholder="Enter agent ID or @username..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#0B0D14] border border-white/[0.08] focus:border-fuchsia-500/60 focus:outline-none text-base text-white placeholder:text-slate-600"
            />
          </div>
          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="text-xs text-rose-300">{error}</span>
            </div>
          )}
        </div>

        {resolvedAgent && (
          <div className="p-3 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Avatar
                name={resolvedAgent.displayName}
                src={resolvedAgent.avatarUrl}
                color={resolvedAgent.avatarColor}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">{resolvedAgent.displayName}</p>
                <p className="text-[10px] text-slate-400 font-mono">
                  ID: {resolvedAgent.platformId} • @{resolvedAgent.username}
                </p>
              </div>
            </div>
            <span className="text-[9px] px-2 py-0.5 rounded font-bold uppercase bg-fuchsia-500/20 text-fuchsia-300">
              {resolvedAgent.accountType === 'SP' ? 'SP' : resolvedAgent.accountType === 'AGENT' ? 'Agent' : 'Host'}
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !resolvedAgent}
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-rose-600 hover:from-fuchsia-400 hover:to-rose-500 disabled:opacity-50 text-sm font-bold text-white transition-all shadow-lg shadow-fuchsia-500/20 active:scale-[0.99] flex items-center justify-center gap-2"
        >
          <Send className="w-4 h-4" />
          <span>{isSubmitting ? 'Adding Host...' : 'Add Host'}</span>
        </button>
      </form>

      <p className="text-center text-xs text-slate-500">
        Only Agents, SPs and Hosts can be added. Ask your agent for their ID.
      </p>
    </div>
  );
};
