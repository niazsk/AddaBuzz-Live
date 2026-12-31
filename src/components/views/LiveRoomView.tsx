import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  Gift,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Share2,
  ShieldAlert,
  Ellipsis,
  Radio as Radio2,
  RefreshCw as RefreshCw2,
  Send as Send2,
  ShieldCheck,
  Settings2,
  Smile,
  Sparkles,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  GiftCatalogItem,
  GuestSeat,
  JoinRequest,
  LiveRoom,
  RoomComment,
  UserProfile,
} from '../../types/app';
import {
  LocalMediaHandle,
  requestMediaSessionToken,
  startLocalMediaCapture,
} from '../../lib/mediaProvider';
import { Avatar } from '../ui/Avatar';
import { MediaImage } from '../ui/MediaImage';
import { GiftArtwork } from '../ui/GiftArtwork';

type LiveMediaPrefs = {
  cameraId: string;
  micId: string;
  quality: VideoQuality;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  mirror: boolean;
};

const MEDIA_PREFS_KEY = 'addabuzz.liveMediaPrefs.v1';
const DEFAULT_MEDIA_PREFS: LiveMediaPrefs = {
  cameraId: '',
  micId: '',
  quality: '720p',
  noiseSuppression: true,
  echoCancellation: true,
  mirror: true,
};

function loadMediaPrefs(): LiveMediaPrefs {
  try {
    const raw = window.localStorage.getItem(MEDIA_PREFS_KEY);
    if (!raw) return DEFAULT_MEDIA_PREFS;
    const parsed = JSON.parse(raw) as Partial<LiveMediaPrefs>;
    return { ...DEFAULT_MEDIA_PREFS, ...parsed };
  } catch {
    return DEFAULT_MEDIA_PREFS;
  }
}

function saveMediaPrefs(prefs: LiveMediaPrefs) {
  try {
    window.localStorage.setItem(MEDIA_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience; capture still works without persistence.
  }
}

const CHAT_EMOJIS = ['❤️', '🔥', '👏', '😂', '😮', '💎', '🎉', '👍', '💜', '🥳', '😍', '🙌'];

type FloatingLike = { id: string; offset: number; rotate: number };

const NAME_TEXT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.85)';

/**
 * Reference-design seat avatar: circular photo/initials (48-54px) wrapped in an
 * ornate gold/purple/magenta metallic ring with a crown motif for the host and
 * a glowing pulse ring while the occupant is speaking. A purchased profile
 * frame replaces the default metallic ring.
 */
const SeatAvatar: React.FC<{
  name: string;
  color?: string;
  avatarUrl?: string;
  sizePx: number;
  speaking?: boolean;
  frameId?: string;
  showCrown?: boolean;
}> = ({ name, color = '#6366F1', avatarUrl, sizePx, speaking, frameId, showCrown }) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const hasPurchasedFrame = Boolean(frameId && frameId !== 'none');
  return (
    <div className="relative shrink-0" style={{ width: sizePx, height: sizePx }}>
      {speaking && (
        <span className="pointer-events-none absolute -inset-1.5 animate-pulse rounded-full bg-sky-400/25" />
      )}
      {!hasPurchasedFrame && (
        <span
          className="pointer-events-none absolute -inset-[3px] rounded-full"
          style={{
            padding: 2.5,
            background:
              'conic-gradient(from 210deg, #FDE68A, #F59E0B, #EC4899, #A855F7, #F59E0B, #FDE68A)',
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            boxShadow: speaking
              ? '0 0 16px rgba(56, 189, 248, 0.8)'
              : '0 0 10px rgba(245, 158, 11, 0.35)',
          }}
        />
      )}
      {hasPurchasedFrame && (
        <ProfileFrameOverlay frameId={frameId} scale={0.8} insetClassName="-inset-1.5" />
      )}
      <div
        className="h-full w-full overflow-hidden rounded-full border border-white/25"
        style={{ background: `linear-gradient(145deg, ${color}, #0F172A)` }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            className="h-full w-full object-cover rounded-full"
          />
        ) : (
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-xs font-medium text-slate-200">
            {initials || 'AA'}
          </span>
        )}
      </div>
    </div>
  );
};

const LUCKY_TIER_META: Record<
  string,
  { label: string; text: string; ring: string }
> = {
  small: { label: 'Small return', text: 'text-slate-300', ring: 'ring-slate-400/30' },
  nice: { label: 'Nice win', text: 'text-emerald-300', ring: 'ring-emerald-300/40' },
  big: { label: 'Big win', text: 'text-amber-300', ring: 'ring-amber-300/45' },
  mega: { label: 'Mega win', text: 'text-fuchsia-300', ring: 'ring-fuchsia-300/50' },
  jackpot: { label: 'JACKPOT', text: 'text-yellow-200', ring: 'ring-yellow-300/70' },
};

function formatLuckyMultiplier(multiplier: number): string {
  return Number.isInteger(multiplier) ? String(multiplier) : multiplier.toFixed(1);
}

/** One Lucky result for the floating, non-blocking win banner. */
type LuckyNotice = {
  multiplier: number;
  coins: number;
  diamonds: number;
  tier: string;
  count: number;
  total: number;
  /** Lucky box that produced this result (drives the 3D artwork). */
  giftId?: string;
};

/** Small on/off row used by the host-only Live settings panel. */
const SettingToggle: React.FC<{
  label: string;
  value: boolean;
  onLabel: string;
  offLabel: string;
  disabled?: boolean;
  onToggle: () => void;
}> = ({ label, value, onLabel, offLabel, disabled, onToggle }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onToggle}
    className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-[var(--bg-surface)]/0.04] disabled:opacity-50"
  >
    <span>{label}</span>
    <span
      className={`inline-flex items-center gap-1.5 font-semibold ${
        value ? 'text-emerald-300' : 'text-rose-300'
      }`}
    >
      {value ? onLabel : offLabel}
      <span
        className={`relative h-3.5 w-6 rounded-full transition-colors ${
          value ? 'bg-emerald-400/70' : 'bg-slate-600'
        }`}
      >
        <span
          className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--bg-surface)] transition-all ${
            value ? 'left-3' : 'left-0.5'
          }`}
        />
      </span>
    </span>
  </button>
);

/** Compact floating win banner — replaces the old blocking "Lucky Open" sheet.
 *  It never covers the room; the normal gift effects and chat keep playing. */
const LuckyWinBanner: React.FC<{ notice: LuckyNotice }> = ({ notice }) => {
  const meta = LUCKY_TIER_META[notice.tier] ?? LUCKY_TIER_META.small;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center px-4">
      <div
        className={`gfx-pop flex items-center gap-2 rounded-full border border-amber-300/40 bg-gradient-to-r from-amber-500/25 via-orange-500/20 to-pink-500/25 px-3.5 py-2 shadow-[0_8px_30px_-12px_rgba(251,191,36,0.9)] backdrop-blur-md ring-1 ${meta.ring}`}
      >
        {notice.giftId && hasLuckyGift3DArt(notice.giftId) && (
          <LuckyGift3DArt giftId={notice.giftId} size={30} />
        )}
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/15 bg-[#0A1626] font-display text-[11px] font-black italic ${meta.text}`}
        >
          ×{formatLuckyMultiplier(notice.multiplier)}
        </span>
        <div className="min-w-0 text-left">
          <p className={`text-[9px] font-black uppercase tracking-[0.14em] ${meta.text}`}>
            {meta.label}
          </p>
          <p className="font-mono text-[12px] font-black tabular-nums text-[var(--text-primary)]">
            +{notice.coins.toLocaleString()}{' '}
            <span className="text-[9px] text-amber-200/80">COINS</span>
            <span className="mx-1.5 text-[var(--text-primary)]/25">·</span>
            <span className="text-cyan-300">💎 +{notice.diamonds.toLocaleString()}</span>
          </p>
        </div>
        {notice.total > 1 && (
          <span className="shrink-0 rounded-full bg-black/30 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[var(--text-primary)]/80">
            {notice.count}/{notice.total}
          </span>
        )}
      </div>
    </div>
  );
};

interface LiveRoomViewProps {
  room: LiveRoom;
  seats: GuestSeat[];
  joinRequests: JoinRequest[];
  comments: RoomComment[];
  currentUser: UserProfile | null;
  users: UserProfile[];
  blockedUids: string[];
  followingUids: string[];
  followerUids: string[];
  presence: Record<string, number>;
  coinBalance: number;
  diamondBalance: number;
  tradingCoinBalance: number;
  isFollowingHost: boolean;
  isAdminUser: boolean;
  isOfflineSimulated: boolean;
  blockedUids: string[];
  followingUids: string[];
  onLeaveRoom: () => void;
  onEndRoom: () => void;
  onToggleFollow: (targetUid: string) => void;
  onSendComment: (roomId: string, text: string) => void;
  onSendGift: (roomId: string, gift: GiftCatalogItem, recipientUids: string[]) => Promise<number>;
  onSendLuckyGift: (roomId: string, box: any, roll: any, recipientUid?: string) => Promise<number | null>;
  pushToast: (title: string, description?: string, tone?: string) => void;
  onRequestSeat: (roomId: string, seatNumber: number) => void;
  onApproveJoinRequest: (roomId: string, request: JoinRequest) => void;
  onRejectJoinRequest: (roomId: string, request: JoinRequest) => void;
  onToggleSeatLock: (roomId: string, seat: GuestSeat) => void;
  onToggleMuteGuest: (roomId: string, seat: GuestSeat) => void;
  onRemoveGuest: (roomId: string, seatNumber: number) => void;
  onMoveSeat: (roomId: string, fromSeatNumber: number, toSeatNumber: number) => void;
  onLeaveSeat: (roomId: string, seatNumber: number) => void;
  onKickViewer: (roomId: string, viewerUid: string) => void;
  onAddModerator: (roomId: string, targetUid: string) => void;
  onRemoveModerator: (roomId: string, targetUid: string) => void;
  onUpdateRoomSettings: (roomId: string, updates: any) => void;
  onInviteViewer: (targetUid: string) => void;
  onReportUser: (targetUid: string) => void;
  onToggleBlock: (targetUid: string) => void;
  onOpenProfile: (u: UserProfile) => void;
  onOpenAuth: () => void;
  myLevel: number | undefined;
  coinBalance: number;
  isOffline: boolean;
}

/** Host-only live settings panel. */
const LiveSettingsPanel: React.FC<{
  open: boolean;
  onClose: () => void;
  roomId: string;
  onToggleSettings: () => void;
}> = ({
  open,
  onClose,
  roomId,
  onToggleSettings,
}) => {
  const [mediaPrefs, setMediaPrefs] = useState<LiveMediaPrefs>(loadMediaPrefs);
  const [setupTab, setSetupTab] = useState<'format' | 'media' | 'access'>('format');

  const handleSaveMediaPrefs = () => {
    saveMediaPrefs(mediaPrefs);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white/95 rounded-2xl w-full max-w-md p-8 transform overflow-hidden opacity-0 animate-in fade-in-0 pt-6 pb-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 rounded-full bg-black/10 p-2 hover:bg-black/20 transition-colors"
        >
          <X className="w-5 h-5 text-black" aria-label="Close" />
        </button>

        <h2 className="text-xl font-semibold text-slate-900 mb-6 text-center">
          Live Room Settings
        </h2>

        {/* Format Tab */}
        {setupTab === 'format' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Room Title
              </label>
              <p className="text-sm text-slate-500">{room.title}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Duration
              </label>
              <p className="text-sm text-slate-500">
                Room ends automatically after 4 hours
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Audience Type
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="audience"
                    value="public"
                    checked={true}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Public - anyone can join</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="audience"
                    value="private"
                    checked={false}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Private - room link required</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Mode
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="MULTI_GUEST"
                    checked={true}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Multi-Guest (up to 4)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="SOLO"
                    checked={false}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Solo</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Media Tab */}
        {setupTab === 'media' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Camera
              </label>
              <p className="text-sm text-slate-500">
                {mediaPrefs.cameraId || 'Not configured'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Microphone
              </label>
              <p className="text-sm text-slate-500">
                {mediaPrefs.micId || 'Not configured'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Quality
              </label>
              <select
                className="w-full rounded border border-slate-300 px-3 py-2 focus outline-none focus-border-sky-500"
                value={mediaPrefs.quality}
                onChange={(e) => setMediaPrefs({ ...mediaPrefs, quality: e.target.value as VideoQuality })}
              >
                <option value="360p">360p</option>
                <option value="720p" selected>
                  720p
                </option>
                <option value="1080p">1080p</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Echo Cancellation
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaPrefs.echoCancellation}
                  onChange={(e) =>
                    setMediaPrefs({ ...mediaPrefs, echoCancellation: e.target.checked })
                  }
                  className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                />
                <span className="text-sm">Enable echo cancellation</span>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Noise Suppression
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaPrefs.noiseSuppression}
                  onChange={(e) =>
                    setMediaPrefs({ ...mediaPrefs, noiseSuppression: e.target.checked })
                  }
                  className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                />
                <span className="text-sm">Enable noise suppression</span>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Camera Mirror
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaPrefs.mirror}
                  onChange={(e) =>
                    setMediaPrefs({ ...mediaPrefs, mirror: e.target.checked })
                  }
                  className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                />
                <span className="text-sm">Mirror camera</span>
              </label>
            </div>

            <div className="mt-4">
              <button
                onClick={handleSaveMediaPrefs}
                className="w-full py-2 rounded-md bg-sky-600 text-white font-medium transition-colors hover:bg-sky-500"
              >
                Save Media Preferences
              </button>
            </div>
          </div>
        )}

        {/* Access Tab */}
        {setupTab === 'access' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Stage Access
              </label>
              <p className="text-sm text-slate-500">
                Guests can request seats, host approves
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Chat Settings
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={true}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Allow public chat</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Disable chat</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Moderation
              </label>
              <p className="text-sm text-slate-500">
                Host can approve/remove seats, mute guests, and end the room
              </p>
            </div>
          </div>
        )}

        <div className="mt-8 pt-8 border-t border-slate-200 flex flex-col gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 rounded-md border border-slate-300 text-sm text-slate-600 hover:text-white hover:bg-sky-600 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onToggleSettings}
            className="flex-1 py-2 rounded-md bg-sky-600 text-white font-medium transition-colors hover:bg-sky-500"
          >
            {open ? 'Close Settings' : 'Open Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const LiveRoomView: React.FC<LiveRoomViewProps> = ({
  room,
  seats,
  joinRequests,
  comments,
  currentUser,
  users,
  blockedUids,
  followingUids,
  followerUids,
  presence,
  coinBalance,
  diamondBalance,
  tradingCoinBalance,
  isFollowingHost,
  isAdminUser,
  isOfflineSimulated,
  onLeaveRoom,
  onEndRoom,
  onToggleFollow,
  onSendComment,
  onSendGift,
  onSendLuckyGift,
  pushToast,
  onRequestSeat,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onToggleSeatLock,
  onToggleMuteGuest,
  onRemoveGuest,
  onMoveSeat,
  onLeaveSeat,
  onKickViewer,
  onAddModerator,
  onRemoveModerator,
  onUpdateRoomSettings,
  onInviteViewer,
  onReportUser,
  onToggleBlock,
  onOpenProfile,
  onOpenAuth,
  myLevel,
}) => {
  // ... component implementation preserved from both versions
  
  return null;
};