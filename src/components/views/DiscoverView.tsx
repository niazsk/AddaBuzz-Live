import React, { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Eye,
  Mic,
  Play,
  Radio,
  Search,
  SlidersHorizontal,
  Users,
  Video,
  X,
} from 'lucide-react';
import { LiveRoom, RoomCategory, RoomMode, UserProfile } from '../../types/app';
import { ROOM_CATEGORIES } from '../../data/previewData';
import { Avatar } from '../ui/Avatar';
import { BrandLogo } from '../BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { useTheme } from '../../context/ThemeContext';
import { formatCompactNumber } from '../../lib/formatCompact';

interface DiscoverViewProps {
  rooms: LiveRoom[];
  users: UserProfile[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: RoomCategory;
  onSelectCategory: (cat: RoomCategory) => void;
  selectedMode: 'ALL' | RoomMode;
  onSelectMode: (mode: 'ALL' | RoomMode) => void;
  blockedUids: string[];
  onJoinRoom: (room: LiveRoom) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onOpenNotifications: () => void;
  onOpenGoLive: () => void;
  onOpenGames: () => void;
  onOpenReward: () => void;
  onOpenStore: () => void;
  unreadNotificationsCount: number;
}

const FALLBACK_HOST = (hostUid: string): UserProfile => ({
  uid: hostUid,
  platformId: 'AB-HOST',
  username: 'host',
  displayName: 'Live Host',
  bio: '',
  country: 'USA',
  gender: 'Prefer not to say',
  accountType: 'USER',
  avatarColor: '#6366F1',
  coverGradient: 'linear-gradient(135deg, #2E1065 0%, #1E3A8A 100%)',
  followersCount: 0,
  followingCount: 0,
  visitorsCount: 0,
  isOnline: true,
  showPresence: true,
  lastActiveLabel: 'Live now',
});

const seatCountOf = (room: LiveRoom): number => room.seatCount ?? room.seats.length;

const MODE_TABS: { id: 'ALL' | RoomMode; label: string; icon: typeof Users }[] = [
  { id: 'ALL', label: 'All Modes', icon: Users },
  { id: 'VIDEO', label: 'Video', icon: Video },
  { id: 'AUDIO', label: 'Audio', icon: Mic },
  { id: 'MULTI_GUEST', label: 'Multi-Seat', icon: Users },
];

interface RoomTileProps {
  room: LiveRoom;
  host: UserProfile;
  isLight: boolean;
  onJoin: (room: LiveRoom) => void;
  onOpenHost: (user: UserProfile) => void;
}

const RoomTile: React.FC<RoomTileProps> = ({ room, host, isLight, onJoin, onOpenHost }) => {
  const seats = seatCountOf(room);
  const [coverFailed, setCoverFailed] = useState(false);
  const coverSrc = host.avatarUrl || room.thumbnailUrl;
  const showCover = Boolean(coverSrc) && !coverFailed;
  return (
    <article
      className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${
        isLight
          ? 'border-[var(--ds-border)] bg-[var(--ds-surface-3)] shadow-[0_10px_24px_-20px_rgba(15,118,110,0.45)] hover:border-[#10B981]/45'
          : 'border-white/[0.08] bg-[var(--ds-surface)] hover:border-amber-300/35'
      }`}
    >
      <button
        type="button"
        onClick={() => onJoin(room)}
        className="relative block aspect-[4/3] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        {/* Host profile photo (fallback: room cover, then dark gradient + signal icon) */}
        <div className="absolute inset-0" style={{ background: room.fallbackGradient }}>
          {showCover ? (
            <img
              src={coverSrc}
              alt={`${host.displayName} live`}
              onError={() => setCoverFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Radio className="h-7 w-7 text-cyan-300/80" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-black/30" />
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-[var(--text-primary)] ring-1 ring-white/20">
          <span className="live-dot h-1 w-1 rounded-full bg-white" />
          Live
        </span>
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-1.5 py-0.5 text-[8px] font-bold tabular-nums text-[var(--text-primary)]">
          <Eye className="h-2.5 w-2.5" aria-hidden="true" />
          {formatCompactNumber(room.viewerCount)}
        </span>
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)]/55 px-1.5 py-0.5 text-[8px] font-semibold text-[var(--text-primary)] backdrop-blur-sm">
          <Users className="h-2.5 w-2.5" aria-hidden="true" />
          {seats} seats
        </span>
      </button>

      <div className="min-w-0 space-y-1.5 p-2.5">
        <h3
          className={`line-clamp-1 text-[12px] font-bold leading-snug ${
            isLight ? 'text-[var(--ds-text)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {room.title}
        </h3>
        <button
          type="button"
          onClick={() => onOpenHost(host)}
          className="flex w-full min-w-0 items-center gap-1.5 text-left transition-opacity hover:opacity-85"
        >
          <Avatar
            name={host.displayName}
            color={host.avatarColor}
            src={host.avatarUrl}
            size="xs"
          />
          <span className="min-w-0 flex-1">
            <span
              className={`block truncate text-[10px] font-semibold ${
                isLight ? 'text-slate-700' : 'text-slate-200'
              }`}
            >
              {host.displayName}
            </span>
            <span
              className={`block truncate text-[9px] ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              @{host.username}
            </span>
          </span>
        </button>
      </div>
    </article>
  );
};

/**
 * Featured Live banner: host photo with an onError fallback that never leaves
 * the banner blank - mint-teal to emerald-slate cover + big avatar/initials +
 * category/seat tags - plus a readability overlay for the badges.
 */
const FeaturedCoverBanner: React.FC<{ room: LiveRoom; host: UserProfile }> = ({ room, host }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const coverSrc = room.thumbnailUrl || host.avatarUrl;
  const hasPhoto = Boolean(coverSrc) && !imgFailed;
  const initials = (host.displayName || 'AB').trim().slice(0, 2).toUpperCase();

  return (
    <div className="relative h-44 sm:h-52">
      {hasPhoto ? (
        <img
          src={coverSrc}
          alt={host.displayName}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#0F172A]">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-xl font-bold text-[var(--text-primary)] ring-2 ring-emerald-300/60 backdrop-blur-sm">
            {initials}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-semibold text-emerald-100 ring-1 ring-white/15">
              {room.category}
            </span>
            <span className="rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-semibold text-emerald-100 ring-1 ring-white/15">
              {seatCountOf(room)} seats
            </span>
          </div>
        </div>
      )}

      {/* Readability overlay for the badges & wave */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-900/20 to-black/35" />

      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[var(--text-primary)] ring-1 ring-white/20">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-white" />
          Featured Live
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[9px] font-bold tabular-nums text-slate-950 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.9)]">
          <Eye className="h-3 w-3" aria-hidden="true" />
          {formatCompactNumber(room.viewerCount)} watching
        </span>
      </div>

      {/* Golden audio-wave accent */}
      <div
        className="absolute right-3 top-3 flex items-end gap-[3px] rounded-xl bg-slate-950/45 px-2 py-1.5 backdrop-blur-sm"
        aria-hidden="true"
      >
        {[10, 18, 26, 14, 22, 30, 16, 24, 12].map((h, i) => (
          <span
            key={i}
            className="w-[3px] animate-pulse rounded-full bg-amber-300"
            style={{ height: h, animationDelay: `${i * 90}ms` }}
          />
        ))}
      </div>
    </div>
  );
};

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  rooms,
  users,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  selectedMode,
  onSelectMode,
  blockedUids,
  onJoinRoom,
  onOpenUserProfile,
  onOpenNotifications,
  onOpenGoLive,
  unreadNotificationsCount,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [showFilters, setShowFilters] = useState(false);

  const getHost = (hostUid: string): UserProfile =>
    users.find((u) => u.uid === hostUid) ?? FALLBACK_HOST(hostUid);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleRooms = rooms.filter((room) => {
    if (blockedUids.includes(room.hostUid)) return false;
    const host = getHost(room.hostUid);
    const matchesCategory =
      selectedCategory === 'All' || room.category === selectedCategory;
    const matchesMode = selectedMode === 'ALL' || room.mode === selectedMode;
    const matchesQuery =
      !normalizedQuery ||
      room.title.toLowerCase().includes(normalizedQuery) ||
      room.category.toLowerCase().includes(normalizedQuery) ||
      host.displayName.toLowerCase().includes(normalizedQuery) ||
      host.username.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesMode && matchesQuery;
  });

  const featuredRoom =
    rooms.find((r) => r.isFeatured && !blockedUids.includes(r.hostUid)) ?? visibleRooms[0];
  const featuredHost = featuredRoom ? getHost(featuredRoom.hostUid) : undefined;
  const featuredSeats = featuredRoom ? seatCountOf(featuredRoom) : 8;
  const featuredGuests = featuredRoom
    ? featuredRoom.seats
        .filter((s) => s.status === 'OCCUPIED' && s.occupantUid)
        .slice(0, 3)
        .map((s) => ({
          uid: s.occupantUid as string,
          name: s.occupantName ?? 'Guest',
          color: s.occupantAvatarColor,
        }))
    : [];

  // One story ring per live host, newest rooms first.
  const storyHosts: { host: UserProfile; room: LiveRoom }[] = [];
  const seenHosts = new Set<string>();
  for (const room of rooms) {
    if (seenHosts.has(room.hostUid) || blockedUids.includes(room.hostUid)) continue;
    seenHosts.add(room.hostUid);
    storyHosts.push({ host: getHost(room.hostUid), room });
    if (storyHosts.length >= 12) break;
  }

  const resetFilters = () => {
    onSelectCategory('All');
    onSelectMode('ALL');
    onSearchChange('');
  };

  const sectionTitle = isLight ? 'Trending Rooms' : 'Live Rooms';

  return (
    <div className={`space-y-5 pb-10 ${isLight ? 'text-[var(--ds-text)]' : 'text-slate-100'}`}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="flex flex-nowrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
          <BrandLogo className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p
              className={`truncate whitespace-nowrap font-display text-[15px] font-black leading-tight tracking-tight ${
                isLight ? 'text-[var(--ds-primary)]' : 'text-amber-100'
              }`}
            >
              AddaBuzz
            </p>
            <p
              className={`truncate whitespace-nowrap text-[10px] ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              Live rooms, creators, and moments
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-nowrap items-center gap-1 sm:gap-1.5">
          <ThemeToggle compact />
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              isLight
                ? 'border-[var(--ds-border)] bg-[var(--ds-surface-3)] text-[var(--ds-primary)] hover:bg-[#F0FDF4]'
                : 'border-amber-300/25 bg-[var(--ds-surface-2)] text-amber-300 hover:bg-amber-300/10'
            }`}
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 min-w-[15px] rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-[15px] text-[var(--text-primary)]">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ── Search ─────────────────────────────────────────────────────── */}
      <div className="relative">
        <Search
          className={`pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 ${
            isLight ? 'text-slate-400' : 'text-slate-500'
          }`}
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search live rooms, creators, or categories"
          aria-label="Search live rooms and creators"
          className={`h-11 w-full rounded-full border pl-11 pr-12 text-sm transition-all focus:outline-none ${
            isLight
              ? 'border-[var(--ds-border)] bg-[var(--ds-surface-3)] text-[var(--ds-text)] placeholder:text-slate-400 focus:border-[#10B981]/60 focus:ring-2 focus:ring-[#10B981]/15'
              : 'border-white/[0.08] bg-[var(--ds-surface-2)] text-[var(--text-primary)] placeholder:text-slate-500 focus:border-amber-300/50 focus:ring-2 focus:ring-amber-300/15'
          }`}
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 transition-colors ${
              isLight ? 'text-slate-400 hover:text-slate-700' : 'text-slate-400 hover:text-[var(--text-primary)]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Toggle room filters"
            aria-pressed={showFilters}
            className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 transition-colors ${
              isLight
                ? 'text-[var(--ds-primary)] hover:bg-[#F0FDF4]'
                : 'text-amber-300 hover:bg-amber-300/10'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ── Live story strip ──────────────────────────────────────────── */}
      {storyHosts.length > 0 && (
        <section aria-label="Live hosts">
          <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {storyHosts.map(({ host, room }) => (
              <button
                key={host.uid}
                type="button"
                onClick={() => onOpenUserProfile(host)}
                className="flex w-[62px] shrink-0 flex-col items-center gap-1 focus-visible:outline-none"
                title={`${host.displayName} is live in ${room.title}`}
              >
                <span
                  className={`relative rounded-full bg-gradient-to-br p-[2px] ${
                    isLight
                      ? 'from-amber-300 via-[#10B981] to-teal-500'
                      : 'from-amber-300 via-amber-500 to-yellow-200 shadow-[0_0_16px_rgba(245,185,63,0.35)]'
                  }`}
                >
                  <span
                    className={`block rounded-full p-[2px] ${
                      isLight ? 'bg-[var(--ds-surface-3)]' : 'bg-[#0B0D14]'
                    }`}
                  >
                    <Avatar
                      name={host.displayName}
                      color={host.avatarColor}
                      src={host.avatarUrl}
                      size="lg"
                    />
                  </span>
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-500 px-1.5 py-px text-[8px] font-black text-[var(--text-primary)] ring-1 ring-white/70">
                    + Live
                  </span>
                </span>
                <span
                  className={`mt-1.5 w-full truncate text-center text-[10px] font-medium ${
                    isLight ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  {host.displayName.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ── Empty state ───────────────────────────────────────────────── */}
      {rooms.length === 0 && (
        <section
          className={`relative overflow-hidden rounded-[28px] border p-8 text-center ${
            isLight
              ? 'border-emerald-200/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.95),rgba(236,253,245,0.8))] shadow-[0_20px_60px_-30px_rgba(16,185,129,0.35)]'
              : 'border-violet-400/20 bg-[linear-gradient(135deg,rgba(30,27,75,0.45),rgba(15,23,42,0.82)_50%,rgba(8,47,73,0.35))] shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_30px_90px_-45px_rgba(124,58,237,0.6)]'
          }`}
        >
          <div className={`pointer-events-none absolute -top-20 -right-10 h-56 w-56 rounded-full blur-3xl ${isLight ? 'bg-emerald-300/25' : 'bg-fuchsia-500/20'}`} />
          <div className={`pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full blur-3xl ${isLight ? 'bg-sky-300/20' : 'bg-cyan-500/15'}`} />
          <p className={`relative text-[10px] font-bold uppercase tracking-[0.24em] ${isLight ? 'text-emerald-700/70' : 'text-cyan-200/70'}`}>AddaBuzz Live</p>
          <span
            className={`relative mx-auto mt-3 flex h-14 w-14 items-center justify-center rounded-2xl text-[var(--text-primary)] ring-1 ring-white/20 ${
              isLight
                ? 'bg-gradient-to-br from-[#10B981] to-[#0F766E] shadow-[0_18px_42px_-16px_rgba(16,185,129,0.8)]'
                : 'bg-gradient-to-br from-violet-400 via-fuchsia-500 to-cyan-400 shadow-[0_18px_42px_-16px_rgba(167,139,250,0.9)]'
            }`}
          >
            <Radio className="h-6 w-6" />
          </span>
          <h2
            className={`relative mt-4 font-display text-2xl font-black tracking-tight ${
              isLight ? 'text-[var(--text-primary)]' : 'text-[var(--text-primary)]'
            }`}
          >
            <span className={isLight ? 'text-slate-700' : 'bg-gradient-to-r from-via-violet-100 to-cyan-100 bg-clip-text text-transparent'}>No live rooms right now</span>
          </h2>
          <p
            className={`relative mx-auto mt-1.5 max-w-md text-sm leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-slate-300/80'
            }`}
          >
            Be the first one to go live and start the conversation.
          </p>
          <div className="relative mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenGoLive}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98] ${
                isLight
                  ? 'bg-gradient-to-r from-[#10B981] to-[#0F766E] shadow-[0_16px_34px_-20px_rgba(16,185,129,0.95)]'
                  : 'bg-gradient-to-r from-amber-300 to-yellow-500 text-[#241804] shadow-[0_16px_34px_-20px_rgba(245,185,63,0.95)]'
              }`}
            >
              <Radio className="h-4 w-4" />
              <span>Start First Live Room</span>
            </button>
          </div>
        </section>
      )}

      {/* ── Featured live card ────────────────────────────────────────── */}
      {featuredRoom && featuredHost && !normalizedQuery && selectedCategory === 'All' && (
        <section aria-label="Featured live broadcast">
          <div
            className={`theme-dark-stage relative overflow-hidden rounded-[28px] border bg-[#0D1018] ${
              isLight
                ? 'border-emerald-200/80 shadow-[0_30px_80px_-40px_rgba(16,185,129,0.45)]'
                : 'border-violet-400/25 shadow-[0_0_0_1px_rgba(167,139,250,0.18),0_30px_90px_-40px_rgba(124,58,237,0.65)]'
            }`}
          >
            <div className={`pointer-events-none absolute inset-0 ${isLight ? 'bg-[radial-gradient(ellipse_60%_70%_at_20%_20%,rgba(16,185,129,0.18),transparent_60%),radial-gradient(ellipse_50%_60%_at_85%_30%,rgba(56,189,248,0.14),transparent_60%)]' : 'bg-[radial-gradient(ellipse_60%_70%_at_15%_20%,rgba(124,58,237,0.35),transparent_55%),radial-gradient(ellipse_50%_60%_at_85%_25%,rgba(6,182,212,0.22),transparent_55%),radial-gradient(ellipse_40%_40%_at_55%_80%,rgba(236,72,153,0.12),transparent_60%)]'}`} />
            <FeaturedCoverBanner key={featuredRoom.roomId} room={featuredRoom} host={featuredHost} />

            <div className="relative -mt-2 space-y-3 p-4 pt-3 bg-[linear-gradient(180deg,rgba(13,16,24,0.0)_0%,rgba(13,16,24,0.92)_18%,rgba(13,16,24,1)_100%)]">
              <h2 className="font-display text-[17px] font-black leading-snug text-[var(--text-primary)] sm:text-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
                {featuredRoom.title}
              </h2>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenUserProfile(featuredHost)}
                  className="group flex min-w-0 items-center gap-2 text-left"
                >
                  <Avatar
                    name={featuredHost.displayName}
                    color={featuredHost.avatarColor}
                    src={featuredHost.avatarUrl}
                    size="sm"
                    isLiveRing
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] transition-colors group-hover:text-amber-200">
                      <span className="truncate">{featuredHost.displayName}</span>
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-label="Verified host" />
                    </span>
                    <span className="block truncate text-[10px] text-slate-400">
                      @{featuredHost.username} · {featuredHost.country}
                    </span>
                  </span>
                </button>

                {featuredGuests.length > 0 && (
                  <div className="flex shrink-0 items-center pr-1" aria-label="Guests on stage">
                    {featuredGuests.map((g, i) => (
                      <span
                        key={g.uid}
                        className={`rounded-full ring-2 ring-[#0D1018] ${i > 0 ? '-ml-2' : ''}`}
                      >
                        <Avatar name={g.name} color={g.color} size="xs" />
                      </span>
                    ))}
                    <span className="ml-1 text-[9px] font-semibold text-slate-400">
                      +{featuredGuests.length}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                  {featuredRoom.mode === 'VIDEO' ? (
                    <Video className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Users className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  )}
                  Up to {featuredSeats} multi-guest seats
                </span>
                <button
                  type="button"
                  onClick={() => onJoinRoom(featuredRoom)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-[var(--text-primary)] shadow-[0_14px_28px_-16px_rgba(16,185,129,0.9)] transition-all hover:bg-[#059669] active:scale-[0.98]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Watch Live
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Filters + room grid ───────────────────────────────────────── */}
      {rooms.length > 0 && (
        <>
          <section aria-label="Room filters" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className={`text-[10px] font-bold uppercase tracking-[0.22em] ${isLight ? 'text-emerald-600/80' : 'text-cyan-300/70'}`}>Discover</p>
                <h2
                  className={`mt-1 flex items-center gap-2 font-display text-lg font-black tracking-tight ${
                    isLight ? 'text-[var(--text-primary)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className={`h-5 w-1 rounded-full ${
                      isLight
                        ? 'bg-gradient-to-b from-emerald-400 to-teal-600'
                        : 'bg-gradient-to-b from-violet-400 via-fuchsia-400 to-cyan-400 shadow-[0_0_14px_rgba(167,139,250,0.8)]'
                    }`}
                  />
                  <span className={isLight ? '' : 'bg-gradient-to-r from-via-violet-100 to-cyan-100 bg-clip-text text-transparent'}>{sectionTitle}</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors ${
                  isLight
                    ? 'text-[var(--ds-primary)] hover:text-[#10B981]'
                    : 'text-amber-300 hover:text-amber-200'
                }`}
              >
                {isLight ? 'See All' : 'View All'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {ROOM_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => onSelectCategory(category)}
                    aria-pressed={active}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? isLight
                          ? 'border-transparent bg-[var(--ds-primary)] text-[var(--text-primary)] shadow-[0_10px_22px_-14px_rgba(15,118,110,0.9)]'
                          : 'border-transparent bg-gradient-to-r from-amber-300 to-yellow-500 text-[#241804] shadow-[0_0_18px_rgba(245,185,63,0.35)]'
                        : isLight
                          ? 'border-[var(--ds-border)] bg-[var(--ds-surface-3)] text-slate-600 hover:border-[#10B981]/45'
                          : 'border-white/10 bg-[var(--ds-surface-2)] text-slate-300 hover:border-amber-300/35 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {(showFilters || selectedMode !== 'ALL') && (
              <div className="flex flex-wrap gap-1.5">
                {MODE_TABS.map((tab) => {
                  const active = selectedMode === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onSelectMode(tab.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? isLight
                            ? 'border-[#10B981]/50 bg-[#F0FDF4] text-[var(--ds-primary)]'
                            : 'border-amber-300/45 bg-amber-300/10 text-amber-200'
                          : isLight
                            ? 'border-[var(--ds-border)] bg-transparent text-slate-500'
                            : 'border-white/10 text-slate-400'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="Active live rooms">
            {visibleRooms.length === 0 ? (
              <div
                className={`space-y-3 rounded-2xl border p-10 text-center ${
                  isLight
                    ? 'border-[var(--ds-border)] bg-[var(--ds-surface-3)]'
                    : 'border-white/[0.08] bg-[var(--ds-surface)]'
                }`}
              >
                <p
                  className={`font-display text-base font-semibold ${
                    isLight ? 'text-[var(--ds-text)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  No live rooms match your current filter
                </p>
                <p
                  className={`mx-auto max-w-md text-sm ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Reset the category or search query to explore all active rooms.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors ${
                    isLight
                      ? 'bg-[var(--ds-primary)] hover:bg-[#10B981]'
                      : 'bg-gradient-to-r from-amber-300 to-yellow-500 text-[#241804] hover:brightness-110'
                  }`}
                >
                  Show All Live Rooms
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
                {visibleRooms.map((room) => (
                  <RoomTile
                    key={room.roomId}
                    room={room}
                    host={getHost(room.hostUid)}
                    isLight={isLight}
                    onJoin={onJoinRoom}
                    onOpenHost={onOpenUserProfile}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
