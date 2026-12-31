import { formatCompactNumber } from '../../lib/formatCompact';
import { PUBLIC_WEB_URL } from '../../lib/apkDownload';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  Camera,
  ChevronRight,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  Gamepad2,
  Gem,
  Gift,
  Heart,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import { AppSection, UserProfile, WalletTransaction } from '../../types/app';
import { ProfileFrameOverlay } from '../ui/ProfileFrameOverlay';
import { ProfileNamePlate } from '../ui/ProfileNamePlate';
import { FRAME_CHANGE_EVENT, getEquippedFrame, getFrameById } from '../../data/profileFrames';
import { NAME_FRAME_CHANGE_EVENT, getEquippedNameFrame } from '../../data/profileNameFrames';
import { computeLevel, effectiveGiftedCoins, trackedGiftedCoins } from '../../lib/honor';
import { useTheme } from '../../context/ThemeContext';
import { OPTION_TILES, OptionKey } from '../profile/optionTilesData';
import { GlassClayOptionCard } from '../profile/GlassClayOptionCard';
import { GlassClayRoleBadge, ProfileRoleType } from '../profile/RoleBadge';
import { Avatar } from '../ui/Avatar';
import { ProfileImageKind, compressProfileImage } from '../../lib/profileImages';
import {
  accountRoleLabel,
  fetchCoverImage,
  isBdAgentProfile,
  resolveUserProfiles,
  saveCoverImage,
} from '../../lib/firestoreService';
import { visibleBio } from '../../lib/profileBio';

interface ProfileViewProps {
  currentUser: UserProfile | null;
  allUsers: UserProfile[];
  transactions?: WalletTransaction[];
  followingUids: string[];
  followersUids?: string[];
  visitorUids?: string[];
  blockedUids: string[];
  isAdminUser: boolean;
  friendsCount: number;
  coinBalance: number;
  diamondBalance: number;
  tradingCoinBalance?: number;
  onUpdateProfile: (updates: {
    displayName: string;
    bio: string;
    country: string;
    gender: UserProfile['gender'];
    showPresence: boolean;
    avatarUrl?: string;
  }) => Promise<void>;
  onToggleFollow?: (uid: string) => void;
  onStartMessage?: (user: UserProfile) => void;
  onUnblockUser: (uid: string) => void;
  onOpenUserProfile?: (user: UserProfile) => void;
  onOpenSection: (section: AppSection) => void;
  onOpenCoinsPage?: () => void;
  onOpenDiamondsPage?: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onToast?: (
    title: string,
    desc?: string,
    tone?: 'info' | 'success' | 'warning' | 'error'
  ) => void;
}

type TileTone = 'amber' | 'rose' | 'gold' | 'emerald' | 'sky' | 'indigo' | 'violet' | 'fuchsia' | 'cyan';

const TONE_STYLES: Record<TileTone, { chip: string; glow: string }> = {
  amber: { chip: 'from-amber-300 via-orange-500 to-rose-500', glow: 'shadow-amber-500/40' },
  rose: { chip: 'from-rose-300 via-pink-500 to-fuchsia-600', glow: 'shadow-rose-500/40' },
  gold: { chip: 'from-yellow-200 via-amber-400 to-orange-500', glow: 'shadow-amber-400/40' },
  emerald: { chip: 'from-emerald-300 via-teal-500 to-cyan-600', glow: 'shadow-emerald-500/40' },
  sky: { chip: 'from-sky-300 via-blue-500 to-indigo-600', glow: 'shadow-sky-500/40' },
  indigo: { chip: 'from-indigo-300 via-violet-500 to-purple-600', glow: 'shadow-indigo-500/40' },
  violet: { chip: 'from-violet-300 via-purple-500 to-fuchsia-600', glow: 'shadow-violet-500/40' },
  fuchsia: { chip: 'from-fuchsia-300 via-pink-500 to-rose-600', glow: 'shadow-fuchsia-500/40' },
  cyan: { chip: 'from-cyan-300 via-sky-500 to-blue-600', glow: 'shadow-cyan-500/40' },
};

type Tile = {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  tone: TileTone;
  section: AppSection;
};

const CREATOR_TILES: Tile[] = [
  { id: 'reward', label: 'Reward', icon: Gift, tone: 'amber', section: 'reward' },
  { id: 'rank', label: 'Rank', icon: Trophy, tone: 'gold', section: 'rank' },
  { id: 'honor', label: 'Level', icon: ShieldCheck, tone: 'violet', section: 'honor' },
  { id: 'games', label: 'Games', icon: Gamepad2, tone: 'emerald', section: 'games' },
  { id: 'invite', label: 'Invite', icon: Send, tone: 'indigo', section: 'invite' },
];

const COMMERCE_TILES: Tile[] = [
  { id: 'wallet', label: 'Wallet', icon: Wallet, tone: 'amber', section: 'wallet' },
  { id: 'deposit', label: 'Deposit', icon: CreditCard, tone: 'cyan', section: 'deposit' },
  { id: 'store', label: 'Store', icon: ShoppingBag, tone: 'sky', section: 'store' },
];

const AGENT_TILES: Tile[] = [
  { id: 'coins-trading', label: 'Coins Trading', icon: Coins, tone: 'amber', section: 'coins-trading' },
  { id: 'my-host', label: 'My Host', icon: Mic, tone: 'rose', section: 'my-host' },
  { id: 'agent-list', label: 'Agent List', icon: Users, tone: 'indigo', section: 'agent-list' },
  { id: 'invite-agent', label: 'Invite Agent', icon: UserPlus, tone: 'violet', section: 'invite-agent' },
  { id: 'agent-ranking', label: 'Agent Ranking', icon: TrendingUp, tone: 'emerald', section: 'agent-ranking' },
];

const SP_TILES: Tile[] = [
  { id: 'coins-trading', label: 'Coins Trading', icon: Coins, tone: 'amber', section: 'coins-trading' },
  { id: 'my-agent', label: 'My Agent', icon: Users, tone: 'indigo', section: 'my-agent' },
  { id: 'my-host', label: 'My Host', icon: Mic, tone: 'rose', section: 'my-host' },
  { id: 'invite-agent', label: 'Invite Agent', icon: UserPlus, tone: 'violet', section: 'invite-agent' },
  { id: 'agent-ranking', label: 'Agent Ranking', icon: TrendingUp, tone: 'emerald', section: 'agent-ranking' },
];

const BD_AGENT_TILES: Tile[] = [
  { id: 'coins-trading', label: 'Coins Trading', icon: Coins, tone: 'amber', section: 'coins-trading' },
  { id: 'super-agent-list', label: 'SP List', icon: BadgeCheck, tone: 'sky', section: 'super-agent-list' },
  { id: 'agent-list', label: 'Agent List', icon: Users, tone: 'indigo', section: 'agent-list' },
  { id: 'my-host', label: 'My Host', icon: Mic, tone: 'rose', section: 'my-host' },
  { id: 'agent-promote', label: 'SP Promote / Demote', icon: TrendingUp, tone: 'emerald', section: 'agent-promote' },
  { id: 'invite-agent', label: 'Invite Agent', icon: UserPlus, tone: 'cyan', section: 'invite-agent' },
  { id: 'agent-ranking', label: 'Agent Ranking', icon: TrendingUp, tone: 'emerald', section: 'agent-ranking' },
];

export const OPTION_CARD_STYLE = {
  cardClass: "rounded-2xl bg-[#F8F9FB] border border-slate-200/70 shadow-sm p-3 flex flex-col items-center justify-center gap-2",
  iconBoxClass: "w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-md",
  labelClass: "text-[13px] font-medium text-slate-800 text-center leading-tight",
  items: {
    reward: { accentBg: "from-[#FF8A65]/25 to-[#FF5722]/15", tint: "#FF6B4A" },
    rank: { accentBg: "from-[#FFD54F]/30 to-[#FFB300]/15", tint: "#F5A623" },
    level: { accentBg: "from-[#69F0AE]/25 to-[#00BFA5]/15", tint: "#10B981" },
    games: { accentBg: "from-[#4DD0E1]/25 to-[#00ACC1]/15", tint: "#06B6D4" },
    invite: { accentBg: "from-[#4DB6AC]/25 to-[#00897B]/15", tint: "#14B8A6" },
    wallet: { accentBg: "from-[#FFB74D]/25 to-[#F57C00]/15", tint: "#F97316" },
    deposit: { accentBg: "from-[#4FC3F7]/25 to-[#0288D1]/15", tint: "#0EA5E9" },
    store: { accentBg: "from-[#7986CB]/25 to-[#3949AB]/15", tint: "#4F46E5" },
    myAgency: { accentBg: "from-[#80CBC4]/25 to-[#26A69A]/15", tint: "#0D9488" },
    coinsTrading: { accentBg: "from-[#FFCC80]/30 to-[#FB8C00]/15", tint: "#EA580C" },
    myHost: { accentBg: "from-[#81C784]/25 to-[#43A047]/15", tint: "#16A34A" },
    agentList: { accentBg: "from-[#4DD0E1]/25 to-[#0097A7]/15", tint: "#0891B2" },
    inviteAgent: { accentBg: "from-[#64B5F6]/25 to-[#1E88E5]/15", tint: "#2563EB" },
    agentRanking: { accentBg: "from-[#66BB6A]/25 to-[#2E7D32]/15", tint: "#15803D" },
  },
} as const;

type OptionStyleKey = keyof typeof OPTION_CARD_STYLE.items;

const TILE_STYLE_KEY: Record<string, OptionStyleKey> = {
  reward: 'reward',
  rank: 'rank',
  honor: 'level',
  games: 'games',
  invite: 'invite',
  wallet: 'wallet',
  deposit: 'deposit',
  store: 'store',
  'my-agent': 'myAgency',
  'coins-trading': 'coinsTrading',
  'my-host': 'myHost',
  'agent-list': 'agentList',
  'invite-agent': 'inviteAgent',
  'agent-ranking': 'agentRanking',
  'super-agent-list': 'agentList',
  'agent-promote': 'agentRanking',
};

const FALLBACK_OPTION = { accentBg: 'from-slate-300/25 to-slate-500/15', tint: '#64748B' };

// Option key -> existing app route. Handlers/routes stay exactly as before.
const OPTION_SECTION: Record<OptionKey, AppSection> = {
  reward: 'reward',
  rank: 'rank',
  level: 'honor',
  games: 'games',
  invite: 'invite',
  wallet: 'wallet',
  deposit: 'deposit',
  store: 'store',
  my_agency: 'my-agent',
  coins_trading: 'coins-trading',
  my_host: 'my-host',
  agent_list: 'agent-list',
  invite_agent: 'invite-agent',
  agent_ranking: 'agent-ranking',
};

export const ProfileView: React.FC<ProfileViewProps> = ({

  currentUser,
  allUsers,
  transactions = [],
  followingUids,
  followersUids = [],
  visitorUids = [],
  blockedUids,
  isAdminUser,
  friendsCount,
  coinBalance,
  diamondBalance,
  tradingCoinBalance = 0,
  onUpdateProfile,
  onToggleFollow,
  onStartMessage,
  onUnblockUser,
  onOpenUserProfile,
  onOpenSection,
  onOpenCoinsPage,
  onOpenDiamondsPage,
  onOpenAuth,
  onSignOut,
  onToast,
}) => {
  const [statsList, setStatsList] = useState<
    'followers' | 'following' | 'friends' | 'visitors' | null
  >(null);
  // Relationship uids can fall outside the capped user subscription: resolve
  // the missing profiles through the cached batch loader instead of dropping.
  const [extraUsers, setExtraUsers] = useState<Record<string, UserProfile>>({});
  useEffect(() => {
    const uids = Array.from(
      new Set([
        ...followersUids,
        ...followingUids,
        ...visitorUids,
        ...followingUids.filter((uid) => followersUids.includes(uid)),
      ])
    );
    const missing = uids.filter(
      (uid) =>
        uid !== currentUser?.uid &&
        !allUsers.some((u) => u.uid === uid) &&
        !extraUsers[uid]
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
  }, [followersUids, followingUids, visitorUids, allUsers, currentUser?.uid, extraUsers]);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<ProfileImageKind | null>(null);
  // Stylish profile frame chosen in the Store.
  const [equippedFrame, setEquippedFrameState] = useState<string>(() => {
    try { return currentUser ? getEquippedFrame(currentUser.uid) : 'none'; } catch { return 'none'; }
  });

  useEffect(() => {
    setEquippedFrameState(currentUser ? getEquippedFrame(currentUser.uid) : 'none');
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ uid?: string; frameId?: string }>).detail;
      if (!detail || !currentUser || detail.uid === currentUser.uid) {
        setEquippedFrameState(currentUser ? getEquippedFrame(currentUser.uid) : 'none');
      }
    };
    window.addEventListener(FRAME_CHANGE_EVENT, handler);
    return () => window.removeEventListener(FRAME_CHANGE_EVENT, handler);
  }, [currentUser?.uid]);

  // VIP name-plate frame chosen in the Store.
  const [equippedNameFrame, setEquippedNameFrameState] = useState<string>(() => {
    try { return currentUser ? getEquippedNameFrame(currentUser.uid) : 'none'; } catch { return 'none'; }
  });

  useEffect(() => {
    setEquippedNameFrameState(currentUser ? getEquippedNameFrame(currentUser.uid) : 'none');
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ uid?: string; frameId?: string }>).detail;
      if (!detail || !currentUser || detail.uid === currentUser.uid) {
        setEquippedNameFrameState(currentUser ? getEquippedNameFrame(currentUser.uid) : 'none');
      }
    };
    window.addEventListener(NAME_FRAME_CHANGE_EVENT, handler);
    return () => window.removeEventListener(NAME_FRAME_CHANGE_EVENT, handler);
  }, [currentUser?.uid]);
  const levelInfo = computeLevel(
    currentUser ? effectiveGiftedCoins(currentUser, currentUser.uid, transactions) : 0
  );
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const myAgencyOption = OPTION_TILES.find((item) => item.key === 'my_agency');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [coverImage, setCoverImage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser?.uid) return;
    fetchCoverImage(currentUser.uid).then((dataUrl) => {
      if (!cancelled && dataUrl) setCoverImage(dataUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  if (!currentUser) {
    return (
      <div className="pb-8">
        <div className="relative overflow-hidden p-8 text-center sm:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div className="absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-violet-600/25 blur-3xl" />
            <div className="absolute -bottom-24 right-0 h-44 w-44 rounded-full bg-cyan-500/15 blur-3xl" />
          </div>
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-18px_rgba(167,139,250,0.9)]">
            <BadgeCheck className="h-8 w-8 text-white" />
          </div>
          <h1 className="relative mt-4 font-display text-2xl font-bold text-[var(--text-primary)]">
            Your AddaBuzz profile
          </h1>
          <p className="relative mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            Sign in to reserve your username, manage your wallet, follow creators and host live rooms.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="relative mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 hover:from-violet-500 hover:to-fuchsia-500"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </button>
        </div>
      </div>
    );
  }

  const blockedUsers = allUsers.filter((u) => blockedUids.includes(u.uid));
  // The Winged Rose artwork (and the 112206 showcase profile) sway in 3D.
  const frameAnimated =
    currentUser.platformId === '112206' || getFrameById(equippedFrame)?.animated3d === true;
  const isAgentUser =
    currentUser.accountType === 'AGENT' ||
    currentUser.accountType === 'SP' ||
    currentUser.accountType === 'BD Agent';
  const isBdAgent = isBdAgentProfile(currentUser);
  const roleLabel = accountRoleLabel(currentUser);
  const profileRole: ProfileRoleType =
    currentUser.accountType === 'BD Agent'
      ? 'BD AGENT'
      : currentUser.accountType === 'SP'
        ? 'SP'
        : currentUser.accountType === 'AGENT'
          ? 'AGENCY'
          : currentUser.isHost
            ? 'AGENCY'
            : 'USER';

  const friendUids = followingUids.filter((uid) => followersUids.includes(uid));
  const statsListUids: Record<NonNullable<typeof statsList>, string[]> = {
    followers: followersUids,
    following: followingUids,
    friends: friendUids,
    visitors: visitorUids,
  };
  const statsListTitle =
    statsList === 'followers'
      ? 'Followers'
      : statsList === 'following'
      ? 'Following'
      : statsList === 'friends'
      ? 'Friends'
      : 'Visitors';
  const statsListUsers = statsList
    ? statsListUids[statsList]
        .map((uid) => allUsers.find((u) => u.uid === uid) ?? extraUsers[uid])
        .filter((u): u is UserProfile => u !== undefined && u.uid !== currentUser.uid)
        .sort((a, b) => Number(b.isOnline) - Number(a.isOnline))
    : [];

  const statsListAccent = {
    followers: { icon: Users, tile: 'from-emerald-400 to-teal-600', glow: 'shadow-emerald-900/40' },
    following: { icon: UserPlus, tile: 'from-violet-400 to-fuchsia-600', glow: 'shadow-fuchsia-900/40' },
    friends: { icon: Heart, tile: 'from-rose-400 to-pink-600', glow: 'shadow-rose-900/40' },
    visitors: { icon: Eye, tile: 'from-sky-400 to-cyan-600', glow: 'shadow-sky-900/40' },
  }[statsList ?? 'followers'];

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.('Copied', `${label} copied to clipboard.`, 'success');
    } catch {
      onToast?.(label, text, 'info');
    }
  };

  const shareProfile = async () => {
    const url = `${PUBLIC_WEB_URL}/?u=${encodeURIComponent(
      currentUser.platformId
    )}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${currentUser.displayName} on AddaBuzz Live`,
          text: `Find @${currentUser.username} (ID ${currentUser.platformId}) on AddaBuzz Live`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await copyText(url, 'Profile link');
  };

  const handlePhotoPick =
    (kind: ProfileImageKind) => async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setPhotoBusy(kind);
      try {
        const dataUrl = await compressProfileImage(kind, file);
        if (kind === 'avatar') {
          await onUpdateProfile({
            displayName: currentUser.displayName,
            bio: currentUser.bio,
            country: currentUser.country,
            gender: currentUser.gender,
            showPresence: currentUser.showPresence,
            avatarUrl: dataUrl,
          });
          onToast?.('Profile photo updated', undefined, 'success');
        } else {
          await saveCoverImage(currentUser.uid, dataUrl);
          setCoverImage(dataUrl);
          onToast?.('Cover photo updated', undefined, 'success');
        }
      } catch (err) {
        onToast?.(
          'Photo upload failed',
          err instanceof Error ? err.message : 'Could not process this image.',
          'error'
        );
      } finally {
        setPhotoBusy(null);
      }
    };

  const renderTile = (tile: Tile) => {
    const Icon = tile.icon;
    const styleKey = TILE_STYLE_KEY[tile.id];
    const opt = styleKey ? OPTION_CARD_STYLE.items[styleKey] : FALLBACK_OPTION;
    const cardClass = isLight
      ? OPTION_CARD_STYLE.cardClass
      : 'rounded-2xl bg-[#111420] border border-white/[0.08] shadow-sm p-3 flex flex-col items-center justify-center gap-2';
    const labelClass = isLight
      ? OPTION_CARD_STYLE.labelClass
      : 'text-[13px] font-medium text-slate-200 text-center leading-tight';
    return (
      <button
        key={tile.id}
        type="button"
        onClick={() => onOpenSection(tile.section)}
        className={`group ${cardClass} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60`}
      >
        <span
          className={`relative ${OPTION_CARD_STYLE.iconBoxClass} bg-gradient-to-br ${opt.accentBg}`}
          style={{
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -3px 8px ${opt.tint}22, 0 10px 22px -12px ${opt.tint}aa`,
          }}
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[var(--bg-surface)]/70 via-[var(--bg-surface)]/10 to-transparent opacity-80"
          />
          <span
            aria-hidden="true"
            className="absolute inset-x-1 bottom-0.5 h-1/2 rounded-b-2xl"
            style={{ background: `linear-gradient(to top, ${opt.tint}26, transparent)` }}
          />
          <span className="relative" style={{ color: opt.tint }}>
            <Icon className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.25)]" />
          </span>
        </span>
        <span className={labelClass}>{tile.label}</span>
      </button>
    );
  };

  const renderSectionHeading = (title: string, accent = 'from-cyan-400 to-violet-500') => (
    <div className="flex items-center gap-2 px-1">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-gradient-to-r ${accent}`} />
      <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
        {title}
      </h2>
      <span
        aria-hidden="true"
        className="h-px flex-1 bg-gradient-to-r from-[var(--bg-surface)]/0.08 to-transparent"
      />
    </div>
  );

  return (
    <div className="relative space-y-6 pb-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full bg-violet-600/[0.1] blur-3xl"
      />

      <section className="relative">
        <div
          className="theme-dark-stage relative h-36 w-full overflow-hidden rounded-[24px] sm:h-44"
          style={{
            background: coverImage
              ? `center / cover no-repeat url(${coverImage})`
              : currentUser.coverUrl
                ? `center / cover no-repeat url(${currentUser.coverUrl})`
                : 'linear-gradient(135deg, #1e1b4b 0%, #0f766e 45%, #0ea5e9 100%)',
          }}
          data-has-cover={coverImage ? 'true' : 'false'}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 via-black/20 to-transparent"
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_20%_20%,rgba(124,58,237,0.35),transparent_55%),radial-gradient(ellipse_50%_60%_at_85%_30%,rgba(34,211,238,0.22),transparent_60%)]" />
          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" />
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            disabled={photoBusy !== null}
            aria-label="Change cover photo"
            className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-black/35 text-white backdrop-blur-xl transition-colors hover:bg-black/60 disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
          {/* Share / Edit / Settings / Logout entry points live in existing
              navigation (no floating pill on the cover wall). */}
        </div>

        <div className="profile-wall relative px-1 pb-1 sm:px-2">
          <div className="-mt-6 flex items-center justify-between gap-3">
            <span
              className={`relative z-10 inline-flex h-20 w-20 shrink-0 items-center justify-center overflow-visible rounded-full shadow-[0_22px_48px_-20px_rgba(0,0,0,0.95)] ${
                equippedFrame === 'none' ? 'ring-2 ring-cyan-400/50' : ''
              } ${frameAnimated ? 'frame-3d-stage' : ''}`}
            >
              <Avatar
                name={currentUser.displayName}
                color={currentUser.avatarColor}
                src={currentUser.avatarUrl}
                size="xl"
                className="relative z-0"
              />
              <ProfileFrameOverlay
                frameId={equippedFrame}
                className={frameAnimated ? 'frame-3d' : ''}
                scale={0.8}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={photoBusy !== null}
                aria-label="Change profile photo"
                className="absolute -bottom-1 -right-1 z-30 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0A0D16] bg-violet-600 text-white shadow-lg transition-colors hover:bg-violet-500 disabled:opacity-50"
              >
                <Camera className="h-3 w-3" />
              </button>
            </span>
            <span className="self-center">
              <GlassClayRoleBadge role={profileRole} />
            </span>
          </div>

          <div className="mt-4 flex min-w-0 items-center gap-2 py-0.5">
            {equippedNameFrame !== 'none' ? (
              <ProfileNamePlate
                frameId={equippedNameFrame}
                className="w-[min(70vw,230px)] shrink py-0.5"
              >
                <h1 className="max-w-full truncate font-display text-[20px] font-bold leading-none text-[#FFE08A] [text-shadow:0_1px_0_rgba(180,83,9,0.95),0_0_10px_rgba(251,191,36,0.6)] sm:text-[22px]">
                  {currentUser.displayName}
                </h1>
              </ProfileNamePlate>
            ) : (
              <h1 className="min-w-0 truncate font-display text-[22px] font-bold leading-tight text-[var(--text-primary)]">
                {currentUser.displayName}
              </h1>
            )}
            <button
              type="button"
              onClick={() => onOpenSection('honor')}
              title={`${levelInfo.coinsToNextLevel.toLocaleString()} coins to Level ${levelInfo.nextLevel}`}
              aria-label={`Level ${levelInfo.level}. Open level details`}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-amber-200 transition-colors hover:bg-amber-500/20"
            >
              <Crown className="h-3 w-3 text-amber-300" />
              <span>Lv {levelInfo.level}</span>
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[var(--ab-text-muted)]">
            <span>@{currentUser.username}</span>
            <span aria-hidden="true" className="text-[var(--ab-text-muted)] opacity-40">
              ·
            </span>
            <button
              type="button"
              onClick={() => copyText(currentUser.platformId, 'User ID')}
              className="inline-flex items-center gap-1 font-mono text-[var(--ab-text)] transition-colors hover:text-[var(--ab-text)]"
              aria-label="Copy user ID"
            >
              <span>ID {currentUser.platformId}</span>
              <Copy className="h-2.5 w-2.5" />
            </button>
            <span aria-hidden="true" className="text-[var(--ab-text-muted)] opacity-40">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-2.5 w-2.5 text-[var(--ab-text-muted)]" />
              {currentUser.country}
            </span>
          </div>

          {visibleBio(currentUser.bio) && (
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ab-text-secondary)]">
              {visibleBio(currentUser.bio)}
            </p>
          )}

          {isBdAgent ? (
            <button
              type="button"
              onClick={() => onOpenSection('coins-trading')}
              className="mt-4 flex w-full items-center justify-between gap-3 border-y border-[var(--ab-border)] px-1 py-3 text-left transition-colors hover:bg-[var(--ab-pill-bg)]"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ab-pill-border)] bg-[var(--ab-pill-bg)]">
                  <Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                </span>
                <span>
                  <span className="block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                    Coins Trading Balance
                  </span>
                  <span className="mt-0.5 block font-mono text-lg font-black tabular-nums text-[var(--ab-text)]">
                    {formatCompactNumber(tradingCoinBalance)}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ab-text-muted)]" />
            </button>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-4 divide-x divide-[var(--ab-border)] rounded-t-2xl border border-[var(--ab-border)] bg-[var(--ab-surface)] py-1 text-center backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.14),var(--ab-shadow-sm)]">
                <button
                  type="button"
                  onClick={() => setStatsList('followers')}
                  className="group py-2.5 transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <p className="font-mono text-[15px] font-bold tabular-nums text-[var(--ab-text)] transition-colors group-hover:text-cyan-600 dark:group-hover:text-cyan-200">
                    {(currentUser.followersCount ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                    Followers
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStatsList('following')}
                  className="group py-2.5 transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <p className="font-mono text-[15px] font-bold tabular-nums text-[var(--ab-text)] transition-colors group-hover:text-cyan-600 dark:group-hover:text-cyan-200">
                    {(followingUids?.length ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                    Following
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStatsList('friends')}
                  className="group py-2.5 transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <p className="font-mono text-[15px] font-bold tabular-nums text-[var(--ab-text)] transition-colors group-hover:text-cyan-600 dark:group-hover:text-cyan-200">
                    {(friendsCount ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                    Friends
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStatsList('visitors')}
                  className="group py-2.5 transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <p className="font-mono text-[15px] font-bold tabular-nums text-[var(--ab-text)] transition-colors group-hover:text-cyan-600 dark:group-hover:text-cyan-200">
                    {(currentUser.visitorsCount ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                    Visitors
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-2 divide-x divide-[var(--ab-border)] rounded-b-2xl border-t-0 border border-[var(--ab-border)] bg-[var(--ab-surface)] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_12px_28px_-14px_rgba(15,23,42,0.32)]">
                <button
                  type="button"
                  onClick={() => (onOpenCoinsPage ? onOpenCoinsPage() : onOpenSection('wallet'))}
                  className="group flex items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ab-pill-border)] bg-[var(--ab-pill-bg)]">
                    <Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                      Coins
                    </span>
                    <span className="mt-0.5 block truncate font-mono text-sm font-bold tabular-nums text-[var(--ab-text)]">
                      {formatCompactNumber(coinBalance)}
                    </span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ab-text-muted)] transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => (onOpenDiamondsPage ? onOpenDiamondsPage() : onOpenSection('wallet'))}
                  className="group flex items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-[var(--ab-pill-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ab-pill-border)] bg-[var(--ab-pill-bg)]">
                    <Gem className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--ab-text-muted)]">
                      Diamonds
                    </span>
                    <span className="mt-0.5 block truncate font-mono text-sm font-bold tabular-nums text-[var(--ab-text)]">
                      {formatCompactNumber(diamondBalance)}
                    </span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ab-text-muted)] transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoPick('avatar')}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoPick('cover')}
      />
      {photoBusy && (
        <p
          role="status"
          className="flex items-center justify-center gap-2 rounded-2xl border border-cyan-400/20 bg-cyan-500/[0.06] px-4 py-2.5 text-center text-[11px] font-medium text-cyan-100"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300"
          />
          Uploading {photoBusy === 'avatar' ? 'profile photo' : 'cover photo'}…
        </p>
      )}

      {confirmSignOut &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="signout-title"
            onClick={() => setConfirmSignOut(false)}
          >
            <div
              className="w-full max-w-[300px] overflow-hidden rounded-[24px] border border-white/[0.1] bg-[#0B0E18] p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/[0.1]">
                <LogOut className="h-5 w-5 text-rose-300" />
              </span>
              <h2
                id="signout-title"
                className="mt-3 text-center font-display text-base font-semibold text-[var(--text-primary)]"
              >
                Sign out?
              </h2>
              <p className="mt-1 text-center text-[11.5px] leading-relaxed text-slate-400">
                You can sign back in anytime.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(false)}
                  className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.06] text-[11.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)]/0.12]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSignOut(false);
                    onSignOut();
                  }}
                  className="h-9 rounded-xl bg-rose-600 text-[11.5px] font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Creator & social */}
      {!isBdAgent && (
        <section className="space-y-2.5">
          {renderSectionHeading('Creator & Social')}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {OPTION_TILES.filter((item) => item.section === 'top').map((item) => (
              <GlassClayOptionCard
                key={item.key}
                item={item}
                isDark={theme === 'dark'}
                onClick={() => onOpenSection(OPTION_SECTION[item.key])}
              />
            ))}
          </div>
        </section>
      )}

      {/* Commerce */}
      {!isBdAgent && (
        <section className="space-y-2.5">
          {renderSectionHeading('Wallet & Store', 'from-amber-300 to-orange-500')}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {OPTION_TILES.filter(
              (item) =>
                item.section === 'wallet_store' &&
                !(item.key === 'my_agency' && currentUser.accountType !== 'USER')
            ).map((item) => (
              <GlassClayOptionCard
                key={item.key}
                item={item}
                isDark={theme === 'dark'}
                onClick={() => onOpenSection(OPTION_SECTION[item.key])}
              />
            ))}
          </div>
        </section>
      )}

      {/* Agent management */}
      {(isAgentUser || isAdminUser) && (
        <section className="space-y-2.5">
          {renderSectionHeading('Agent Management', 'from-fuchsia-400 to-violet-500')}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {myAgencyOption &&
              (currentUser.accountType === 'SP' ||
                currentUser.accountType === 'AGENT' ||
                currentUser.accountType === 'BD Agent') && (
                <GlassClayOptionCard
                  key="my-agent"
                  item={{ ...myAgencyOption, label: 'My Agent' }}
                  isDark={theme === 'dark'}
                  onClick={() => onOpenSection('my-agent')}
                />
              )}
            {OPTION_TILES.filter((item) => item.section === 'agent_management').map((item) => (
              <GlassClayOptionCard
                key={item.key}
                item={item}
                isDark={theme === 'dark'}
                onClick={() => onOpenSection(OPTION_SECTION[item.key])}
              />
            ))}
          </div>
        </section>
      )}

      {/* Admin panel shortcut — admin accounts only */}
      {isAdminUser && (
        <button
          type="button"
          onClick={() => onOpenSection('admin-panel')}
          className="group flex w-full items-center gap-3 border-t border-violet-500/20 px-1 py-4 text-left transition-colors hover:bg-[var(--bg-surface)]/0.025]"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600 shadow-lg shadow-violet-500/40 ring-1 ring-white/20">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-gradient-to-b from-white/30 via-white/0 to-black/15"
            />
            <LayoutDashboard className="relative h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]" />
          </span>
          <p className="min-w-0 flex-1 text-sm font-semibold text-white">Admin Panel</p>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </button>
      )}

      {/* Account */}
      <section className="space-y-2.5">
        {renderSectionHeading('Account', 'from-sky-400 to-indigo-500')}
        <div className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => onOpenSection('edit-profile')}
            className="group flex w-full items-center justify-between gap-3 px-1 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface)]/0.025]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-400/[0.12] ring-1 ring-violet-300/20">
                <Edit3 className="h-4 w-4 text-violet-300" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-200">Edit Profile</span>
                <span className="block truncate text-[10px] text-slate-400">
                  Name, username, bio, photos and language
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenSection('settings')}
            className="group flex w-full items-center justify-between gap-3 px-1 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface)]/0.025]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400/[0.12] ring-1 ring-sky-300/20">
                <Settings className="h-4 w-4 text-sky-300" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-200">Settings</span>
                <span className="block truncate text-[10px] text-slate-400">
                  Privacy, notifications, security, help
                </span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </section>

      {/* Blocked accounts */}
      {blockedUsers.length > 0 && (
        <section className="space-y-2.5">
          {renderSectionHeading(`Blocked (${blockedUsers.length})`, 'from-rose-400 to-pink-500')}
          <div className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
            {blockedUsers.map((user) => (
              <div key={user.uid} className="flex items-center justify-between gap-3 px-1 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={user.displayName} color={user.avatarColor} size="xs" />
                  <span className="truncate text-xs text-slate-200">
                    {user.displayName} (@{user.username})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblockUser(user.uid)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-surface)]/0.08] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--bg-surface)]/0.15]"
                >
                  <UserX className="w-3 h-3" />
                  <span>Unblock</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Followers / Following / Friends / Visitors list overlay.
          Portal stage convention: a layer portaled to document.body leaves the
          .theme-dark-stage subtree, so light-theme overrides DO apply to it.
          Keep portaled panels theme-aware (paired bg + text tokens) and never
          portal dark-stage-only panels here. */}
      {statsList &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stats-list-title"
            onClick={() => setStatsList(null)}
          >
            <div
              className="flex max-h-[78dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-white/[0.1] bg-[#0B0E18] shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.9)] sm:max-h-[80vh] sm:max-w-md sm:rounded-[26px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" />
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${statsListAccent.tile} text-[var(--text-primary)] shadow-lg ${statsListAccent.glow} ring-1 ring-[var(--border-subtle)]/25`}
                  >
                    <statsListAccent.icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-cyan-300/80">
                      Connections
                    </p>
                    <h2
                      id="stats-list-title"
                      className="mt-0.5 flex items-center gap-1.5 font-display text-base font-semibold text-[var(--text-primary)]"
                    >
                      {statsListTitle}
                      <span className="rounded-full bg-[var(--bg-surface)]/0.08] px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-slate-300 ring-1 ring-white/10">
                        {statsListUsers.length}
                      </span>
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStatsList(null)}
                  aria-label={`Close ${statsListTitle}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.04] text-slate-300 transition-colors hover:bg-[var(--bg-surface)]/0.10] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y divide-white/[0.05] overflow-y-auto pb-[var(--safe-bottom)]">
                {statsListUsers.length === 0 ? (
                  <div className="space-y-2 px-5 py-12 text-center">
                    <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-[var(--bg-surface)]/0.03]">
                      <Users className="h-5 w-5 text-slate-500" aria-hidden="true" />
                    </span>
                    <p className="text-sm font-medium text-slate-200">No {statsListTitle.toLowerCase()} yet</p>
                    <p className="mx-auto max-w-[240px] text-[11px] leading-relaxed text-slate-500">
                      {statsList === 'visitors'
                        ? 'Visitors appear here as people open your profile.'
                        : 'People will show up here as your community grows.'}
                    </p>
                  </div>
                ) : (
                  statsListUsers.map((user) => {
                    const isFollowing = followingUids.includes(user.uid);
                    return (
                      <div
                        key={user.uid}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-surface)]/0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setStatsList(null);
                            onOpenUserProfile?.(user);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <span className="relative shrink-0">
                            <Avatar
                              name={user.displayName}
                              color={user.avatarColor}
                              src={user.avatarUrl}
                              size="sm"
                            />
                            {user.frameId && user.frameId !== 'none' && (
                              <ProfileFrameOverlay frameId={user.frameId} />
                            )}
                            {user.isOnline && (
                              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0B0E18] bg-emerald-400" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {user.displayName}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              @{user.username} · {user.country}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onToggleFollow && (
                            <button
                              type="button"
                              onClick={() => onToggleFollow(user.uid)}
                              className={`h-7 px-2.5 rounded-lg text-[10px] font-semibold transition-colors ${
                                isFollowing
                                  ? 'bg-[var(--bg-surface)]/0.08] text-slate-200 hover:bg-[var(--bg-surface)]/0.14]'
                                  : 'bg-violet-600 text-white hover:bg-violet-500'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                          {onStartMessage && (
                            <button
                              type="button"
                              onClick={() => {
                                setStatsList(null);
                                onStartMessage(user);
                              }}
                              aria-label={`Message ${user.displayName}`}
                              className="w-7 h-7 rounded-lg bg-[var(--bg-surface)]/0.08] hover:bg-[var(--bg-surface)]/0.15] text-[var(--text-primary)] flex items-center justify-center"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setStatsList(null);
                              onOpenUserProfile?.(user);
                            }}
                            aria-label={`View ${user.displayName}`}
                            className="w-7 h-7 rounded-lg bg-[var(--bg-surface)]/0.08] hover:bg-[var(--bg-surface)]/0.15] text-[var(--text-primary)] flex items-center justify-center"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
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
    </div>
  );
};
