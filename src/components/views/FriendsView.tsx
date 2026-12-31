import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Clock,
  Eye,
  Loader2,
  MessageSquare,
  Radio,
  Search,
  ShieldBan,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { FriendRequest, LiveRoom, UserProfile } from '../../types/app';
import { Avatar } from '../ui/Avatar';
import { ProfileFrameOverlay } from '../ui/ProfileFrameOverlay';
import { RoomCard } from '../cards/RoomCard';
import { resolveUserProfiles } from '../../lib/firestoreService';
import { formatRelativeMs, isPresenceOnline } from '../../lib/chatService';
import { useTheme } from '../../context/ThemeContext';

type FriendsTab = 'all' | 'online' | 'following' | 'requests';

interface FriendsViewProps {
  users: UserProfile[];
  rooms: LiveRoom[];
  currentUser: UserProfile | null;
  followingUids: string[];
  followerUids: string[];
  blockedUids: string[];
  friendRequests: FriendRequest[];
  presence: Record<string, number>;
  usersReady: boolean;
  loadError?: string | null;
  canInviteToLive: boolean;
  onOpenAuth: () => void;
  onToggleFollow: (uid: string) => void;
  onToggleBlock: (uid: string) => void;
  onSendFriendRequest: (uid: string) => Promise<void>;
  onAcceptFriendRequest: (request: FriendRequest) => Promise<void>;
  onDeclineFriendRequest: (request: FriendRequest) => Promise<void>;
  onInviteToLive: (uid: string) => void;
  onStartDirectMessage: (user: UserProfile) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onJoinRoom: (room: LiveRoom) => void;
}

interface ConfirmState {
  title: string;
  body: string;
  confirmLabel: string;
  tone: 'danger' | 'default';
  action: () => void;
}

const ONLINE_DOT =
  'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#131726]';

const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 px-3 py-2 text-[11px] font-semibold text-white shadow-lg shadow-fuchsia-900/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-45';
const ghostBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/[0.09] disabled:opacity-45';
const dangerBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-45';

const CreatorBadge: React.FC<{ user: UserProfile }> = ({ user }) => {
  if (user.accountType === 'SP') {
    return (
      <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-200">
        SP
      </span>
    );
  }
  if (user.accountType === 'AGENT') {
    return (
      <span className="rounded-full border border-sky-300/25 bg-sky-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-sky-200">
        Agent
      </span>
    );
  }
  if (user.isHost) {
    return (
      <span className="rounded-full border border-fuchsia-300/25 bg-fuchsia-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-fuchsia-200">
        Host
      </span>
    );
  }
  if (user.isNewCreator) {
    return (
      <span className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-300">
        New
      </span>
    );
  }
  return null;
};

export const FriendsView: React.FC<FriendsViewProps> = ({
  users,
  rooms,
  currentUser,
  followingUids,
  followerUids,
  blockedUids,
  friendRequests,
  presence,
  usersReady,
  loadError,
  canInviteToLive,
  onOpenAuth,
  onToggleFollow,
  onToggleBlock,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onInviteToLive,
  onStartDirectMessage,
  onOpenUserProfile,
  onJoinRoom,
}) => {
  const [tab, setTab] = useState<FriendsTab>('all');
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);

  const byUid = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  // Relationship uids (followers, following, friend requests, live room hosts)
  // can all fall outside the capped 60-user subscription: resolve them through
  // the cached batch loader and merge them here.
  const relationshipUids = useMemo(
    () =>
      Array.from(
        new Set([
          ...followingUids,
          ...followerUids,
          ...friendRequests.flatMap((r) => [r.fromUid, r.toUid]),
          ...rooms.map((r) => r.hostUid),
        ])
      ),
    [followingUids, followerUids, friendRequests, rooms]
  );
  const [extraUsers, setExtraUsers] = useState<Record<string, UserProfile>>({});
  useEffect(() => {
    const missing = relationshipUids.filter(
      (uid) => uid !== currentUser?.uid && !byUid.has(uid) && !extraUsers[uid]
    );
    if (missing.length === 0) return;
    let alive = true;
    void resolveUserProfiles(missing)
      .then((profiles) => {
        if (!alive || profiles.length === 0) return;
        setExtraUsers((prev) => {
          const next = { ...prev };
          profiles.forEach((p) => {
            if (!next[p.uid]) next[p.uid] = p;
          });
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [relationshipUids, byUid, currentUser?.uid, extraUsers]);

  const resolvedByUid = useMemo(() => {
    const merged = new Map(byUid);
    Object.entries(extraUsers).forEach(([uid, profile]) => {
      if (!merged.has(uid)) merged.set(uid, profile);
    });
    return merged;
  }, [byUid, extraUsers]);

  const friends = useMemo(() => {
    const following = new Set(followingUids);
    return followerUids
      .filter((uid) => following.has(uid) && !blockedUids.includes(uid))
      .map((uid) => byUid.get(uid))
      .filter((u): u is UserProfile => Boolean(u) && u!.uid !== currentUser?.uid)
      .sort((a, b) => {
        const aOnline = isPresenceOnline({ uid: a.uid, lastSeenMs: presence[a.uid] ?? 0 });
        const bOnline = isPresenceOnline({ uid: b.uid, lastSeenMs: presence[b.uid] ?? 0 });
        return Number(bOnline) - Number(aOnline);
      });
  }, [followingUids, followerUids, blockedUids, byUid, currentUser?.uid, presence]);

  const followedUsers = useMemo(
    () =>
      followingUids
        .filter((uid) => !blockedUids.includes(uid))
        .map((uid) => resolvedByUid.get(uid))
        .filter((u): u is UserProfile => Boolean(u) && u!.uid !== currentUser?.uid),
    [followingUids, blockedUids, resolvedByUid, currentUser?.uid]
  );

  const followers = useMemo(
    () =>
      followerUids
        .filter((uid) => !blockedUids.includes(uid))
        .map((uid) => resolvedByUid.get(uid))
        .filter((u): u is UserProfile => Boolean(u) && u!.uid !== currentUser?.uid),
    [followerUids, blockedUids, resolvedByUid, currentUser?.uid]
  );

  const onlineFriends = useMemo(
    () =>
      friends.filter(
        (u) =>
          u.showPresence !== false &&
          isPresenceOnline({ uid: u.uid, lastSeenMs: presence[u.uid] ?? 0 })
      ),
    [friends, presence]
  );

  const incomingRequests = useMemo(
    () =>
      currentUser
        ? friendRequests.filter(
            (r) => r.toUid === currentUser.uid && !blockedUids.includes(r.fromUid)
          )
        : [],
    [friendRequests, currentUser, blockedUids]
  );

  const outgoingRequests = useMemo(
    () => (currentUser ? friendRequests.filter((r) => r.fromUid === currentUser.uid) : []),
    [friendRequests, currentUser]
  );

  const recommended = useMemo(() => {
    const friendSet = new Set(friends.map((u) => u.uid));
    return users
      .filter(
        (u) =>
          u.uid !== currentUser?.uid &&
          !friendSet.has(u.uid) &&
          !blockedUids.includes(u.uid) &&
          !followingUids.includes(u.uid)
      )
      .sort(
        (a, b) =>
          Number(Boolean(b.isNewCreator)) - Number(Boolean(a.isNewCreator)) ||
          b.followersCount - a.followersCount
      );
  }, [users, friends, followingUids, blockedUids, currentUser?.uid]);

  const liveFriendRooms = useMemo(() => {
    const friendUids = new Set(friends.map((u) => u.uid));
    return rooms.filter((r) => friendUids.has(r.hostUid));
  }, [rooms, friends]);

  // Never drop a live room while its host profile is still resolving: fall
  // back to room metadata and let the batch resolver fill the real profile in.
  const hostForRoom = (room: LiveRoom): UserProfile =>
    resolvedByUid.get(room.hostUid) ?? {
      uid: room.hostUid,
      platformId: 'AB-HOST',
      username: 'host',
      displayName: 'Live Host',
      bio: '',
      country: '',
      gender: 'Prefer not to say',
      accountType: 'USER',
      avatarColor: '#6366F1',
      coverGradient: room.fallbackGradient,
      followersCount: 0,
      followingCount: 0,
      visitorsCount: 0,
      isOnline: true,
      showPresence: true,
      lastActiveLabel: 'Live now',
    };

  const query = search.trim().toLowerCase();
  const matches = (u: UserProfile) =>
    !query ||
    u.displayName.toLowerCase().includes(query) ||
    u.username.toLowerCase().includes(query) ||
    u.platformId.toLowerCase().includes(query);

  const visibleFriends = friends.filter(matches);
  const visibleOnline = onlineFriends.filter(matches);
  const visibleFollowing = followedUsers.filter(matches);
  const visibleRecommended = recommended.filter(matches);
  const visibleLiveRooms = liveFriendRooms.filter((r) => {
    if (!query) return true;
    const host = byUid.get(r.hostUid);
    return (
      r.title.toLowerCase().includes(query) ||
      r.category.toLowerCase().includes(query) ||
      Boolean(host && matches(host))
    );
  });

  const visibleIncomingRequests = incomingRequests.filter((r) => {
    if (!query) return true;
    const sender = resolvedByUid.get(r.fromUid);
    return (
      r.fromDisplayName.toLowerCase().includes(query) ||
      r.fromUsername.toLowerCase().includes(query) ||
      Boolean(
        sender &&
          (sender.displayName.toLowerCase().includes(query) ||
            sender.username.toLowerCase().includes(query) ||
            sender.platformId.toLowerCase().includes(query))
      )
    );
  });
  const visibleOutgoingRequests = outgoingRequests.filter((r) => {
    if (!query) return true;
    const target = resolvedByUid.get(r.toUid);
    return Boolean(
      target &&
        (target.displayName.toLowerCase().includes(query) ||
          target.username.toLowerCase().includes(query) ||
          target.platformId.toLowerCase().includes(query))
    );
  });

  const presenceLabel = (user: UserProfile): string => {
    if (user.showPresence === false) return 'Presence hidden';
    const lastSeen = presence[user.uid] ?? 0;
    if (isPresenceOnline({ uid: user.uid, lastSeenMs: lastSeen })) return 'Active now';
    if (!lastSeen) return 'Offline';
    return `Active ${formatRelativeMs(lastSeen)} ago`;
  };

  const isFriend = (uid: string) =>
    followingUids.includes(uid) && followerUids.includes(uid);

  const incomingFrom = (uid: string) => incomingRequests.find((r) => r.fromUid === uid);
  const outgoingTo = (uid: string) => outgoingRequests.find((r) => r.toUid === uid);

  const runBusy = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const requestAction = (user: UserProfile) => {
    const incoming = incomingFrom(user.uid);
    if (incoming) {
      return (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() =>
            void runBusy(`accept_${user.uid}`, () => onAcceptFriendRequest(incoming))
          }
          className={primaryBtn}
        >
          {busy === `accept_${user.uid}` ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
          <span>Accept request</span>
        </button>
      );
    }
    if (outgoingTo(user.uid)) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] font-semibold text-amber-200">
          <Clock className="h-3.5 w-3.5" />
          Requested
        </span>
      );
    }
    if (isFriend(user.uid)) return null;
    return (
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void runBusy(`req_${user.uid}`, () => onSendFriendRequest(user.uid))}
        className={primaryBtn}
      >
        {busy === `req_${user.uid}` ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <UserPlus className="h-3.5 w-3.5" />
        )}
        <span>Add friend</span>
      </button>
    );
  };

  const confirmRemoveFriend = (user: UserProfile) =>
    setConfirm({
      title: `Unfollow ${user.displayName}?`,
      body: `This unfollows @${user.username} and breaks your mutual friendship until you both follow each other again. You can send a new friend request later.`,
      confirmLabel: 'Unfollow',
      tone: 'danger',
      action: () => {
        onToggleFollow(user.uid);
        setConfirm(null);
      },
    });

  const confirmBlock = (user: UserProfile) =>
    setConfirm({
      title: `Block @${user.username}?`,
      body: 'They will no longer appear in your friends, search or conversations, and they cannot message you.',
      confirmLabel: 'Block',
      tone: 'danger',
      action: () => {
        onToggleBlock(user.uid);
        setConfirm(null);
      },
    });

  const FriendCard: React.FC<{ user: UserProfile; showRemove?: boolean }> = ({
    user,
    showRemove = true,
  }) => {
    const online =
      user.showPresence !== false &&
      isPresenceOnline({ uid: user.uid, lastSeenMs: presence[user.uid] ?? 0 });
    return (
      <article className="group rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#131726] to-[#0F121C] p-4 transition-colors hover:border-fuchsia-400/25">
        <div className="flex items-start gap-3">
          <button type="button" onClick={() => onOpenUserProfile(user)} className="relative shrink-0">
            <Avatar name={user.displayName} color={user.avatarColor} avatarUrl={user.avatarUrl} size="md" />
            {online && <span className={ONLINE_DOT} />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenUserProfile(user)}
                className="truncate font-display text-sm font-semibold text-white hover:text-fuchsia-200"
              >
                {user.displayName}
              </button>
              <CreatorBadge user={user} />
            </div>
            <p className="truncate text-[11px] text-slate-400">@{user.username}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
              {online && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              {presenceLabel(user)} · {user.followersCount.toLocaleString()} followers
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => onStartDirectMessage(user)} className={primaryBtn}>
            <MessageSquare className="h-3.5 w-3.5" />
            Message
          </button>
          {!isFriend(user.uid) && requestAction(user)}
          <button type="button" onClick={() => onOpenUserProfile(user)} className={ghostBtn}>
            <Eye className="h-3.5 w-3.5" />
            Profile
          </button>
          {canInviteToLive && (
            <button type="button" onClick={() => onInviteToLive(user.uid)} className={ghostBtn}>
              <Radio className="h-3.5 w-3.5 text-rose-300" />
              Invite live
            </button>
          )}
          {showRemove && (
            <button
              type="button"
              onClick={() => confirmRemoveFriend(user)}
              title="Unfollow (breaks mutual friendship)"
              aria-label={`Unfollow ${user.displayName} - removes mutual friendship`}
              className="ml-auto grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
            >
              <UserMinus className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => confirmBlock(user)}
            title="Block user"
            aria-label={`Block ${user.displayName}`}
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
          >
            <ShieldBan className="h-3.5 w-3.5" />
          </button>
        </div>
      </article>
    );
  };

  const tabButton = (key: FriendsTab, label: string, count?: number) => {
    const active = tab === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setTab(key)}
        aria-pressed={active}
        className={`relative min-w-0 flex-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all sm:flex-initial sm:px-3.5 ${
          active
            ? 'bg-gradient-to-r from-violet-600/90 via-fuchsia-600/80 to-pink-600/80 text-white shadow-lg shadow-fuchsia-900/25'
            : isLight
              ? 'bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900 border border-slate-200/80'
              : 'bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-slate-200'
        }`}
      >
        {label}
        {typeof count === 'number' && count > 0 && (
          <span
            className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[9px] tabular-nums ${
              active ? 'bg-white/20 text-white' : isLight ? 'bg-violet-100 text-violet-700' : 'bg-fuchsia-500/20 text-fuchsia-200'
            }`}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  const modalUsers = (
    listModal === 'followers' ? followers : listModal === 'following' ? followedUsers : []
  ).filter(matches);

  const isOnlineNow = (u: UserProfile) =>
    u.showPresence !== false && isPresenceOnline({ uid: u.uid, lastSeenMs: presence[u.uid] ?? 0 });
  const onlineFollowers = followers.filter((u) => !isFriend(u.uid) && isOnlineNow(u)).filter(matches);
  const onlineFollowing = followedUsers
    .filter((u) => !isFriend(u.uid) && isOnlineNow(u))
    .filter(matches);
  // One de-duplicated online count for the header pill, so it always agrees
  // with the green dots shown in the lists and sheets.
  const onlineEveryoneCount = new Map(
    [...friends, ...followers, ...followedUsers]
      .filter(isOnlineNow)
      .map((u) => [u.uid, true] as const)
  ).size;
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <div className="space-y-6 pb-[calc(4.75rem+var(--safe-bottom))]">
      {/* Header */}
      <div className={`relative rounded-[28px] border p-5 sm:p-6 shadow-[0_0_0_1px_rgba(167,139,250,0.10),0_30px_90px_-45px_rgba(124,58,237,0.45)] ${isLight ? 'border-violet-200/70 bg-[linear-gradient(135deg,rgba(255,255,255,0.96),rgba(245,243,255,0.92)_50%,rgba(236,254,255,0.88))]' : 'border-violet-400/20 bg-[linear-gradient(135deg,rgba(46,16,101,0.55),rgba(15,23,42,0.82)_45%,rgba(8,47,73,0.45))]'}`}>
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px]">
          <div className={`absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl ${isLight ? 'bg-fuchsia-300/25' : 'bg-fuchsia-500/25'}`} />
          <div className={`absolute -bottom-24 left-10 h-56 w-56 rounded-full blur-3xl ${isLight ? 'bg-cyan-300/20' : 'bg-cyan-400/20'}`} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 via-fuchsia-500 to-cyan-400 shadow-[0_12px_30px_-10px_rgba(167,139,250,0.9)] ring-1 ring-white/25">
              <UsersRound className="h-6 w-6 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]" />
            </span>
            <div className="min-w-0">
              <p className={`text-[10px] font-bold uppercase tracking-[0.22em] ${isLight ? 'text-violet-600/70' : 'text-cyan-200/70'}`}>Social Hub</p>
              <h1 className="mt-0.5 font-display text-2xl font-black tracking-tight text-[var(--ab-text)]"><span className={isLight ? '' : 'bg-gradient-to-r from-via-violet-100 to-cyan-100 bg-clip-text text-transparent'}>Friends</span></h1>
              <p className={`mt-0.5 text-xs ${isLight ? 'text-slate-600' : 'text-slate-300/80'}`}>
                Your mutual friends, online presence and live rooms across AddaBuzz.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
            <span className="rounded-full border border-white/20 bg-gradient-to-r from-fuchsia-500 to-pink-500 px-2.5 py-1 font-bold text-white shadow-[0_4px_14px_-6px_rgba(217,70,239,0.8)]">
              {friends.length} friends
            </span>
            <span className={`rounded-full border px-2.5 py-1 ${isLight ? 'border-emerald-300/60 bg-emerald-50 text-emerald-700' : 'border-emerald-300/20 bg-emerald-500/10 text-emerald-100'}`}>
              {onlineEveryoneCount} online
            </span>
            <button
              type="button"
              onClick={() => setListModal('followers')}
              className={`rounded-full border px-2.5 py-1 transition-colors ${isLight ? 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white' : 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]'}`}
            >
              {followerUids.length} followers
            </button>
            <button
              type="button"
              onClick={() => setListModal('following')}
              className={`rounded-full border px-2.5 py-1 transition-colors ${isLight ? 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white' : 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]'}`}
            >
              {followingUids.length} following
            </button>
          </div>
        </div>

        <div className="relative mt-4">
          <Search className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friends, creators by name, @username or ID"
            aria-label="Search friends"
            className={`h-10 w-full rounded-xl border pl-10 pr-9 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400/20 ${isLight ? 'border-slate-200 bg-white/90 text-slate-800 placeholder:text-slate-400 focus:border-violet-300' : 'border-[var(--ab-border)] bg-[var(--ab-surface-subtle)]/80 text-white placeholder:text-slate-500 focus:border-fuchsia-400/50'}`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className={`absolute right-2.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full ${isLight ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-700' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="relative mt-4 flex items-center gap-1 sm:gap-1.5">
          {tabButton('all', 'All Friends', friends.length)}
          {tabButton('online', 'Online', onlineFriends.length)}
          {tabButton('following', 'Following', followedUsers.length)}
          {tabButton('requests', 'Requests', incomingRequests.length)}
        </div>
      </div>

      {!currentUser ? (
        <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-10 text-center">
          <p className="font-display text-base font-semibold text-white">
            Sign in to manage your friends
          </p>
          <p className="mx-auto mt-2 max-w-sm text-xs text-slate-400">
            Friend requests, online presence and live invitations are tied to your
            AddaBuzz account.
          </p>
          <button type="button" onClick={onOpenAuth} className={`${primaryBtn} mt-4`}>
            Open sign-in
          </button>
        </div>
      ) : !usersReady ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-white/[0.07]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 rounded bg-white/[0.07]" />
                  <div className="h-2.5 w-1/3 rounded bg-white/[0.05]" />
                </div>
              </div>
              <div className="mt-3 h-8 w-2/3 rounded-lg bg-white/[0.05]" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-400/20 bg-rose-950/20 p-6 text-sm text-rose-200">
          {loadError}
        </div>
      ) : (
        <>
          {tab === 'all' && (
            <div className="space-y-6">
              {visibleLiveRooms.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-70" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                      </span>
                      Live friends
                    </h2>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {visibleLiveRooms.length} broadcasting
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleLiveRooms.map((room) => {
                      const host = hostForRoom(room);
                      return (
                        <RoomCard
                          key={room.roomId}
                          room={room}
                          host={host}
                          onJoinRoom={onJoinRoom}
                          onOpenHostProfile={onOpenUserProfile}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-white">Your friends</h2>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {visibleFriends.length} of {friends.length}
                  </span>
                </div>
                {visibleFriends.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-8 text-center">
                    <p className="text-sm font-semibold text-white">
                      {query ? 'No friends match your search' : 'No friends yet'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {query
                        ? 'Try a different name, @username or platform ID.'
                        : 'Send friend requests to creators below. Friends are mutual follows.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleFriends.map((user) => (
                      <FriendCard key={user.uid} user={user} />
                    ))}
                  </div>
                )}
              </section>

              {visibleRecommended.length > 0 && (
                <section className="space-y-3">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                    <Sparkles className="h-4 w-4 text-fuchsia-300" />
                    Recommended creators
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleRecommended.map((user) => (
                      <FriendCard key={user.uid} user={user} showRemove={false} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'online' && (
            <div className="space-y-6">
              <section className="space-y-3">
                <h2 className="font-display text-base font-semibold text-white">Online friends</h2>
                <p className="text-[11px] text-slate-400">
                  Online status comes from live presence heartbeats, not stored profile flags.
                </p>
                {visibleOnline.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-8 text-center">
                    <p className="text-sm font-semibold text-white">
                      {query ? 'No online friends match your search' : 'No friends are online right now'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {query
                        ? 'Try another search.'
                        : 'Open AddaBuzz on another device to see presence appear here.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleOnline.map((user) => (
                      <FriendCard key={user.uid} user={user} />
                    ))}
                  </div>
                )}
              </section>

              {onlineFollowers.length > 0 && (
                <section className="space-y-3">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                    Online followers
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-emerald-200 ring-1 ring-emerald-300/25">
                      {onlineFollowers.length}
                    </span>
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {onlineFollowers.map((user) => (
                      <FriendCard key={user.uid} user={user} showRemove={false} />
                    ))}
                  </div>
                </section>
              )}

              {onlineFollowing.length > 0 && (
                <section className="space-y-3">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                    Online following
                    <span className="rounded-full bg-fuchsia-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-fuchsia-200 ring-1 ring-fuchsia-300/25">
                      {onlineFollowing.length}
                    </span>
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {onlineFollowing.map((user) => (
                      <FriendCard key={user.uid} user={user} showRemove={false} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'following' && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-white">Following</h2>
              {visibleFollowing.length === 0 ? (
                <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-8 text-center">
                  <p className="text-sm font-semibold text-white">You are not following anyone yet</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Follow creators from the All Friends tab to build your feed.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleFollowing.map((user) => (
                    <article
                      key={user.uid}
                      className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-4"
                    >
                      <div className="flex items-start gap-3">
                        <button type="button" onClick={() => onOpenUserProfile(user)}>
                          <Avatar
                            name={user.displayName}
                            color={user.avatarColor}
                            avatarUrl={user.avatarUrl}
                            size="md"
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-white">
                              {user.displayName}
                            </p>
                            <CreatorBadge user={user} />
                          </div>
                          <p className="truncate text-[11px] text-slate-400">@{user.username}</p>
                          <p className="text-[10px] text-slate-500">
                            {user.followersCount.toLocaleString()} followers
                            {followerUids.includes(user.uid) ? ' · follows you' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {requestAction(user)}
                        <button type="button" onClick={() => onStartDirectMessage(user)} className={ghostBtn}>
                          <MessageSquare className="h-3.5 w-3.5" />
                          Message
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirm({
                              title: `Unfollow ${user.displayName}?`,
                              body: 'Their rooms and updates will stop appearing in your Following feed.',
                              confirmLabel: 'Unfollow',
                              tone: 'danger',
                              action: () => {
                                onToggleFollow(user.uid);
                                setConfirm(null);
                              },
                            })
                          }
                          className={ghostBtn}
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Unfollow
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'requests' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="space-y-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Incoming requests
                </h2>
                {visibleIncomingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-6 text-xs text-slate-400">
                    {query && incomingRequests.length > 0
                      ? 'No incoming requests match your search.'
                      : 'No pending friend requests right now.'}
                  </div>
                ) : (
                  visibleIncomingRequests.map((req) => {
                    const sender = resolvedByUid.get(req.fromUid);
                    return (
                      <div
                        key={req.requestId}
                        className="rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-[#1A1030] to-[#111420] p-4"
                      >
                        <div className="flex items-start gap-3">
                          <Avatar
                            name={req.fromDisplayName || sender?.displayName || 'Creator'}
                            color={req.fromAvatarColor}
                            avatarUrl={req.fromAvatarUrl}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-white">
                              {req.fromDisplayName || sender?.displayName || `@${req.fromUsername}`}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              @{req.fromUsername} · {req.timestampLabel}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() =>
                              void runBusy(`acc_${req.requestId}`, () =>
                                onAcceptFriendRequest(req)
                              )
                            }
                            className={primaryBtn}
                          >
                            {busy === `acc_${req.requestId}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" />
                            )}
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() =>
                              void runBusy(`dec_${req.requestId}`, () =>
                                onDeclineFriendRequest(req)
                              )
                            }
                            className={ghostBtn}
                          >
                            <X className="h-3.5 w-3.5" />
                            Decline
                          </button>
                          {sender && (
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile(sender)}
                              className={ghostBtn}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Profile
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Sent requests
                </h2>
                {visibleOutgoingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-6 text-xs text-slate-400">
                    {query && outgoingRequests.length > 0
                      ? 'No sent requests match your search.'
                      : 'You have not sent any friend requests.'}
                  </div>
                ) : (
                  visibleOutgoingRequests.map((req) => {
                    const target = resolvedByUid.get(req.toUid);
                    const label = target?.displayName ?? `User ${req.toUid.slice(0, 6)}`;
                    return (
                      <div
                        key={req.requestId}
                        className="flex items-center gap-3 rounded-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] p-4"
                      >
                        <Avatar
                          name={label}
                          color={target?.avatarColor}
                          avatarUrl={target?.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">{label}</p>
                          <p className="text-[10px] text-slate-400">
                            Requested · {req.timestampLabel}
                          </p>
                        </div>
                        {target && (
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(target)}
                            className={ghostBtn}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            void runBusy(`cancel_${req.requestId}`, () =>
                              onDeclineFriendRequest(req)
                            )
                          }
                          className={dangerBtn}
                        >
                          {busy === `cancel_${req.requestId}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <X className="h-3.5 w-3.5" />
                          )}
                          Cancel
                        </button>
                      </div>
                    );
                  })
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* Followers / following sheet - portaled to body and lifted above the
          bottom navigation bar so no row can hide under it.
          Portal stage convention: layers portaled to document.body leave the
          .theme-dark-stage subtree, so light-theme overrides DO apply to them.
          Keep portaled panels theme-aware (paired bg + text tokens) and never
          portal dark-stage-only panels here. */}
      {listModal &&
        createPortal(
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-[var(--bg-surface)]/70 p-0 pb-[calc(var(--bottom-nav-height,76px)+var(--safe-bottom))] backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={listModal === 'followers' ? 'Followers' : 'Following'}
          onClick={() => setListModal(null)}
        >
          <div
            className="flex max-h-[72dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#111420] sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" />
            <div className="flex items-center justify-between px-4 pt-2">
              <h2 className="flex items-center gap-1.5 font-display text-base font-semibold text-white">
                {listModal === 'followers' ? 'Followers' : 'Following'}
                <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-slate-300 ring-1 ring-white/10">
                  {listModal === 'followers' ? followerUids.length : followingUids.length}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setListModal(null)}
                aria-label="Close list"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-[calc(var(--safe-bottom)+0.75rem)]">
              {modalUsers.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  {query
                    ? 'No one matches your search.'
                    : listModal === 'followers'
                      ? 'No followers yet.'
                      : 'You are not following anyone yet.'}
                </p>
              ) : (
                modalUsers.map((user) => {
                  const followsMe = followerUids.includes(user.uid);
                  const mutual = followsMe && followingUids.includes(user.uid);
                  return (
                  <div key={user.uid} className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-white/[0.04]">
                    <span className="relative shrink-0">
                      <Avatar name={user.displayName} color={user.avatarColor} avatarUrl={user.avatarUrl} size="sm" />
                      {user.frameId && user.frameId !== 'none' && (
                        <ProfileFrameOverlay frameId={user.frameId} />
                      )}
                      {user.isOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 z-20 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--lt-surface,#111420)]" />
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setListModal(null);
                        onOpenUserProfile(user);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-white">
                        <span className="truncate">{user.displayName}</span>
                        {mutual ? (
                          <span className="shrink-0 rounded-full bg-fuchsia-500/15 px-1.5 py-px text-[8px] font-bold uppercase tracking-wide text-fuchsia-200 ring-1 ring-fuchsia-300/25">
                            Mutual
                          </span>
                        ) : followsMe ? (
                          <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-px text-[8px] font-bold uppercase tracking-wide text-emerald-200 ring-1 ring-emerald-300/25">
                            Follows you
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[10px] text-slate-400">@{user.username}</p>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      {listModal === 'following' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirm({
                              title: `Unfollow ${user.displayName}?`,
                              body: `This unfollows @${user.username} and breaks your mutual friendship until you both follow each other again.`,
                              confirmLabel: 'Unfollow',
                              tone: 'danger',
                              action: () => {
                                onToggleFollow(user.uid);
                                setConfirm(null);
                              },
                            })
                          }
                          aria-label={`Unfollow ${user.displayName}`}
                          title="Unfollow"
                          className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => onStartDirectMessage(user)} className={ghostBtn}>
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={confirm.title}
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#111420] p-5">
            <h2 className="font-display text-base font-bold text-white">{confirm.title}</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{confirm.body}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className={ghostBtn}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirm.action()}
                className={confirm.tone === 'danger' ? dangerBtn : primaryBtn}
              >
                {confirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
