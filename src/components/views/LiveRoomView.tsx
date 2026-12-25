import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Ban,
  Camera,
  Check,
  Cherry,
  Crown,
  Eye,
  Flag,
  Flower2,
  Gamepad2,
  Gift,
  Heart,
  Loader2,
  Lock,
  MessagesSquare,
  Mic,
  MicOff,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  SwitchCamera,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  GiftCatalogItem,
  GuestSeat,
  JoinRequest,
  LiveRoom,
  RoomComment,
  RoomMode,
  RoomModerator,
  ToastMessage,
  UserProfile,
} from '../../types/app';
import {
  LocalMediaHandle,
  VIDEO_QUALITIES,
  VideoQuality,
  describeMediaError,
  listMediaDevices,
  requestMediaSessionToken,
  startLocalMediaCapture,
} from '../../lib/mediaProvider';
import { AgoraRoomHandle, connectAgoraRoom } from '../../lib/agoraClient';
import { toAgoraUid } from '../../lib/agoraIds';
import { attemptMediaPlay, releaseMediaElement, retryPendingAudio } from '../../lib/audioPlayback';
import { useAudioBlockedCount } from '../../hooks/useAudioBlocked';
import { useWakeLock } from '../../hooks/useWakeLock';
import {
  ViewerStreamState,
  joinGuestStream,
  joinViewerStream,
  startGuestBroadcast,
  startHostBroadcast,
} from '../../lib/webrtcBroadcast';
import {
  postRoomMessageDoc,
  sendRoomLikesDoc,
  subscribeRoomLikes,
  subscribeRoomModerators,
  subscribeRoomPresence,
} from '../../lib/firestoreService';
import { Avatar } from '../ui/Avatar';
import { MediaImage } from '../ui/MediaImage';
import { GiftArtwork } from '../ui/GiftArtwork';
import { LuckyGift3DArt, hasLuckyGift3DArt } from '../gifts/LuckyGift3DArt';
import { GiftEffectsOverlay, GiftFx } from '../ui/GiftEffectsOverlay';
import { RoomChatMessage } from '../ui/RoomChatMessage';
import { ProfileFrameOverlay } from '../ui/ProfileFrameOverlay';
import { GIFT_BY_ID, giftTier, GiftTier } from '../../data/gifts';
import { ArmchairIcon, RoyalNeonLoungeShell, getRoomSeatLayout } from '../room/RoyalNeonLoungeShell';
import { SeatNumberPlaque } from '../room/LuxurySeat';
import {
  LUCKY_BY_ID,
  LUCKY_GIFTS,
  LuckyGiftBox,
  LuckyRollV2 as LuckyRoll,
  luckyMaxPayout,
  rollLucky,
} from '../../data/luckyGifts';
import { FruitManorLiveBoard } from '../games/FruitManorLiveBoard';
import { GoldenFlowerLiveBoard } from '../games/GoldenFlowerLiveBoard';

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
          <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span
            className="flex h-full w-full items-center justify-center font-display font-semibold text-white select-none"
            style={{ fontSize: Math.max(11, sizePx * 0.34) }}
          >
            {initials || 'AB'}
          </span>
        )}
      </div>
      {showCrown && (
        <span className="absolute -top-2 left-1/2 z-10 grid h-3.5 w-3.5 -translate-x-1/2 place-items-center rounded-full bg-amber-400 shadow-[0_1px_4px_rgba(0,0,0,0.6)] ring-1 ring-amber-200/70">
          <Crown className="h-2 w-2 text-[#1A1206]" strokeWidth={2.75} />
        </span>
      )}
    </div>
  );
};

/** Seat name row: optional host/admin badge + truncated bold white username. */
const SeatNameRow: React.FC<{ name: string; showHostBadge?: boolean; compact?: boolean }> = ({
  name,
  showHostBadge = false,
  compact = false,
}) => (
  <div className="flex min-w-0 max-w-full items-center justify-center gap-1">
    {showHostBadge && (
      <span className="grid h-3 w-3 shrink-0 place-items-center rounded-full bg-emerald-500 ring-1 ring-emerald-300/60">
        <Crown className="h-2 w-2 text-white" strokeWidth={2.75} />
      </span>
    )}
    <p
      className={`truncate font-semibold text-white ${compact ? 'text-[9.5px]' : 'text-[10.5px]'}`}
      style={{ textShadow: NAME_TEXT_SHADOW, maxWidth: 110 }}
    >
      {name}
    </p>
  </div>
);

const SeatGiftCounter: React.FC<{ diamonds: number; compact?: boolean }> = ({
  diamonds,
  compact = false,
}) => (
  <div className="flex min-w-0 items-center justify-center gap-1 text-cyan-200">
    <Gift className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} shrink-0`} />
    <span
      className={`truncate font-mono font-bold tabular-nums ${compact ? 'text-[9px]' : 'text-[10px]'}`}
      style={{ textShadow: NAME_TEXT_SHADOW }}
    >
      {diamonds.toLocaleString()}
    </span>
  </div>
);

const GuestTileMedia: React.FC<{
  stream: MediaStream;
  muted: boolean;
  name: string;
  color?: string;
  speaking?: boolean;
  audioOnly?: boolean;
}> = ({ stream, muted, audioOnly }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const audio = audioRef.current;
    const video = videoRef.current;
    if (audio) audio.srcObject = stream;
    if (video) video.srcObject = stream;
    // Unmuted remote audio may be blocked until the next gesture.
    attemptMediaPlay(audio);
    return () => {
      releaseMediaElement(audio);
    };
  }, [stream, muted]);
  useEffect(() => () => releaseMediaElement(audioRef.current), []);
  const hasVideo = stream.getVideoTracks().length > 0;
  return (
    <>
      {/* Kept in the DOM with zero layout: display:none breaks media in some
          WebViews, and removing it stops audio entirely. */}
      <audio
        ref={audioRef}
        autoPlay
        muted={muted}
        className="pointer-events-none absolute h-px w-px opacity-0"
      />
      {hasVideo && !audioOnly ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : null}
    </>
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
    className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-white/[0.04] disabled:opacity-50"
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
          className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ${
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
          <p className="font-mono text-[12px] font-black tabular-nums text-white">
            +{notice.coins.toLocaleString()}{' '}
            <span className="text-[9px] text-amber-200/80">COINS</span>
            <span className="mx-1.5 text-white/25">·</span>
            <span className="text-cyan-300">💎 +{notice.diamonds.toLocaleString()}</span>
          </p>
        </div>
        {notice.total > 1 && (
          <span className="shrink-0 rounded-full bg-black/30 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-white/80">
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
  host: UserProfile;
  users: UserProfile[];
  currentUser: UserProfile | null;
  isAdminUser: boolean;
  gifts: GiftCatalogItem[];
  coinBalance: number;
  isFollowingHost: boolean;
  isOfflineSimulated: boolean;
  blockedUids: string[];
  followingUids: string[];
  onLeaveRoom: () => void;
  onEndRoom: (roomId: string) => Promise<void>;
  onToggleFollow: (uid: string) => void;
  onSendComment: (roomId: string, text: string) => void | Promise<void>;
  onSendGift: (roomId: string, gift: GiftCatalogItem, recipientUids: string[]) => Promise<number>;
  onSendLuckyGift: (
    roomId: string,
    box: LuckyGiftBox,
    roll: LuckyRoll,
    recipientUid?: string
  ) => Promise<number | null>;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
  onRequestSeat: (roomId: string, seatNumber: number) => void;
  onApproveJoinRequest: (roomId: string, request: JoinRequest) => void;
  onRejectJoinRequest: (roomId: string, request: JoinRequest) => void;
  onToggleSeatLock: (roomId: string, seat: GuestSeat) => void;
  onToggleMuteGuest: (roomId: string, seat: GuestSeat) => void;
  onRemoveGuest: (roomId: string, seatNumber: number) => void;
  onMoveSeat: (roomId: string, fromSeatNumber: number, toSeatNumber: number) => void;
  onLeaveSeat: (roomId: string, seatNumber: number) => void;
  onKickViewer: (roomId: string, viewerUid: string) => void;
  onDeleteComment: (roomId: string, comment: RoomComment) => void;
  onAddModerator: (roomId: string, uid: string) => void;
  onRemoveModerator: (roomId: string, uid: string) => void;
  onUpdateRoomSettings: (
    roomId: string,
    updates: {
      isPrivateFollowersOnly?: boolean;
      mode?: RoomMode;
      seatCount?: number;
      allowGuestRequests?: boolean;
      allowViewerComments?: boolean;
      allowGifts?: boolean;
      hostApprovalForGuests?: boolean;
    }
  ) => Promise<void>;
  onInviteViewer: (uid: string) => void;
  onReportUser: (uid: string) => void;
  onToggleBlock: (uid: string) => void;
  onOpenProfile: (user: UserProfile) => void;
  onOpenAuth: () => void;
  /** Current viewer's honor level, stamped on chat + join notices. */
  myLevel?: number;
}

export const LiveRoomView: React.FC<LiveRoomViewProps> = ({
  room,
  seats,
  joinRequests,
  comments,
  host,
  users,
  currentUser,
  isAdminUser,
  gifts,
  coinBalance,
  isFollowingHost,
  isOfflineSimulated,
  blockedUids,
  followingUids,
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
  onDeleteComment,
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
  // Inside an active live room the screen must never sleep (any device).
  useWakeLock(true);
  const isOwnerHost = Boolean(currentUser && room.hostUid === currentUser.uid);
  const [moderators, setModerators] = useState<RoomModerator[]>([]);
  useEffect(() => {
    if (!currentUser) {
      setModerators([]);
      return;
    }
    return subscribeRoomModerators(room.roomId, setModerators);
  }, [room.roomId, currentUser?.uid]);
  const isModerator = Boolean(
    currentUser && moderators.some((m) => m.uid === currentUser.uid)
  );
  const canModerate = isOwnerHost || isAdminUser || isModerator;
  const canModerateSeats = canModerate;
  const canEditRoomSettings = isOwnerHost || isAdminUser;
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsModTarget, setSettingsModTarget] = useState('');
  const allowGuestRequests = room.allowGuestRequests !== false;
  const allowViewerComments = room.allowViewerComments !== false;
  const allowGifts = room.allowGifts !== false;
  const hostApprovalForGuests = room.hostApprovalForGuests !== false;

  /** Persist one room setting (host / admin only). */
  const updateSetting = async (
    label: string,
    updates: Parameters<typeof onUpdateRoomSettings>[1]
  ) => {
    if (!canEditRoomSettings || settingsBusy || isOfflineSimulated) return;
    setSettingsBusy(true);
    try {
      await onUpdateRoomSettings(room.roomId, updates);
      pushToast('Room settings updated', label, 'success');
    } catch (error) {
      pushToast(
        'Could not update settings',
        error instanceof Error ? error.message : 'Please try again.',
        'error'
      );
    } finally {
      setSettingsBusy(false);
    }
  };
  const mySeat = useMemo(
    () =>
      currentUser
        ? seats.find(
            (s) => s.status === 'OCCUPIED' && s.occupantUid === currentUser.uid
          )
        : undefined,
    [seats, currentUser]
  );
  const canPublishLocalMedia = Boolean(room.status === 'LIVE' && (isOwnerHost || mySeat));
  const isSolo = room.mode === 'VIDEO';

  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(room.mode === 'AUDIO');
  const [cameraFacing, setCameraFacing] = useState<'Front' | 'Rear'>('Front');
  const [mediaActive, setMediaActive] = useState(false);
  const [mediaStarting, setMediaStarting] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [mediaPrefs, setMediaPrefs] = useState<LiveMediaPrefs>(loadMediaPrefs);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [peerCount, setPeerCount] = useState(0);

  const [viewerUids, setViewerUids] = useState<string[]>([]);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [kickTargetUid, setKickTargetUid] = useState<string | null>(null);

  const [likeServerTotal, setLikeServerTotal] = useState(0);
  const [likeLocalPending, setLikeLocalPending] = useState(0);
  const [floatingLikes, setFloatingLikes] = useState<FloatingLike[]>([]);
  const pendingLikesRef = useRef(0);
  const likeFlushTimerRef = useRef<number | null>(null);
  const lastServerLikeTotalRef = useRef<number | null>(null);
  const floatingLikeSeqRef = useRef(0);

  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [messageMenuId, setMessageMenuId] = useState<string | null>(null);

  const mediaHandleRef = useRef<LocalMediaHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  // Viewers hear the room straight away (no "tap for sound" gate).
  const [remoteMuted, setRemoteMuted] = useState(false);
  const audioBlockedCount = useAudioBlockedCount();
  const [broadcastState, setBroadcastState] = useState<ViewerStreamState>('connecting');
  const [reconnectTick, setReconnectTick] = useState(0);
  const [guestStreams, setGuestStreams] = useState<Record<string, MediaStream>>({});
  const agoraHandleRef = useRef<AgoraRoomHandle | null>(null);
  const [rtcMode, setRtcMode] = useState<'checking' | 'agora' | 'p2p'>('checking');
  const [agoraConnected, setAgoraConnected] = useState(false);
  const [appResumeTick, setAppResumeTick] = useState(0);
  const appPausedRef = useRef(false);
  const [mediaVersion, setMediaVersion] = useState(0);

  const [chatInput, setChatInput] = useState('');
  const [boardTab, setBoardTab] = useState<'chat' | 'fruit' | 'golden'>('chat');
  const [showGamesModal, setShowGamesModal] = useState(false);
  const [showGiftTray, setShowGiftTray] = useState(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>(gifts[0]?.giftId ?? '');
  const [giftTab, setGiftTab] = useState<'all' | GiftTier | 'lucky'>('all');
  const [giftTargetUids, setGiftTargetUids] = useState<string[]>([]);
  const [giftBusy, setGiftBusy] = useState(false);
  const [actionSheetSeat, setActionSheetSeat] = useState<GuestSeat | null>(null);
  const [luckyBoxId, setLuckyBoxId] = useState<string>(Object.values(LUCKY_GIFTS)[0]?.giftId ?? '');
  const [luckyQty, setLuckyQty] = useState<1 | 5 | 10>(1);
  const [luckyBusy, setLuckyBusy] = useState(false);
  const [luckyNotice, setLuckyNotice] = useState<LuckyNotice | null>(null);
  const luckyNoticeTimerRef = useRef<number | null>(null);
  const luckyBox = Object.values(LUCKY_GIFTS).find((b) => b.giftId === luckyBoxId) ?? Object.values(LUCKY_GIFTS)[0];
  const selectedGift = gifts.find((g) => g.giftId === selectedGiftId) ?? null;
  const visibleGifts =
    giftTab === 'all' ? gifts : giftTab === 'lucky' ? [] : gifts.filter((g) => giftTier(g.price) === giftTab);

  // Anyone on stage can receive: the host plus every occupied guest seat.
  // Guests AND plain viewers see the same list, so both can send gifts/lucky.
  const giftTargets = useMemo(() => {
    const list: Array<{
      uid: string;
      name: string;
      username: string;
      avatarColor?: string;
      avatarUrl?: string;
      isHost: boolean;
      isViewer?: boolean;
      seatNumber?: number;
    }> = [];

    if (host.uid !== currentUser?.uid) {
      list.push({
        uid: host.uid,
        name: host.displayName,
        username: host.username,
        avatarColor: host.avatarColor,
        avatarUrl: host.avatarUrl,
        isHost: true,
      });
    }

    if (!isSolo) {
      seats.forEach((seat) => {
        if (
          seat.status === 'OCCUPIED' &&
          seat.occupantUid &&
          seat.occupantUid !== host.uid &&
          seat.occupantUid !== currentUser?.uid &&
          !list.some((t) => t.uid === seat.occupantUid)
        ) {
          const profile = users.find((u) => u.uid === seat.occupantUid);
          list.push({
            uid: seat.occupantUid,
            name: seat.occupantName ?? profile?.displayName ?? 'Guest',
            username: seat.occupantUsername ?? profile?.username ?? 'guest',
            avatarColor: seat.occupantAvatarColor ?? profile?.avatarColor,
            avatarUrl: profile?.avatarUrl,
            isHost: false,
            seatNumber: seat.seatNumber,
          });
        }
      });
    }
    // Video live room: the host can gift the connected viewers, otherwise the
    // host would have no gift target at all (they cannot gift themselves).
    if (isSolo && (isOwnerHost || isAdminUser)) {
      const byUid = new Map(users.map((u) => [u.uid, u]));
      viewerUids.forEach((uid) => {
        if (!uid || uid === currentUser?.uid || uid === host.uid) return;
        if (list.some((t) => t.uid === uid)) return;
        const profile = byUid.get(uid);
        const comment = comments.find((c) => c.uid === uid);
        list.push({
          uid,
          name: profile?.displayName ?? comment?.displayName ?? 'Viewer',
          username: profile?.username ?? comment?.username ?? `viewer_${uid.slice(0, 6)}`,
          avatarColor: profile?.avatarColor ?? '#6366F1',
          avatarUrl: profile?.avatarUrl,
          isHost: false,
          isViewer: true,
        });
      });
    }
    return list;
  }, [
    host,
    seats,
    currentUser?.uid,
    isSolo,
    isOwnerHost,
    isAdminUser,
    users,
    viewerUids,
    comments,
  ]);

  const selectedGiftTargets = giftTargets.filter((target) =>
    giftTargetUids.includes(target.uid)
  );
  const allGiftTargetsSelected =
    giftTargets.length > 0 && selectedGiftTargets.length === giftTargets.length;
  const selectedGiftTotal = selectedGift ? selectedGift.price * selectedGiftTargets.length : 0;
  const luckyTotalCost = luckyBox.price * luckyQty * selectedGiftTargets.length;
  const giftSelectionBusy = giftBusy || luckyBusy;

  // Single entry point for every "send a gift" affordance (option strip button,
  // seat tap, host tile tap). Opening the tray always preselects a real target
  // so guests and viewers can send in one tap instead of hunting for a chip.
  const openGiftTray = (preferredUid?: string) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!giftsAllowed) {
      pushToast(
        'Gifts are off',
        'The host has turned off gifts in this room.',
        'warning'
      );
      return;
    }
    setGiftTargetUids((current) => {
      if (preferredUid) return [preferredUid];
      if (current.some((uid) => giftTargets.some((t) => t.uid === uid))) return current;
      const fallback = giftTargets[0]?.uid;
      return fallback ? [fallback] : [];
    });
    setChatInputOpen(false);
    setShowGiftTray(true);
  };

  const toggleGiftTray = () => {
    if (showGiftTray) {
      setShowGiftTray(false);
      return;
    }
    openGiftTray();
  };

  // Tapping a host/guest seat opens the gift + lucky tray targeted at them.
  const openGiftForUid = (uid: string) => {
    if (!uid || uid === currentUser?.uid) return;
    openGiftTray(uid);
  };

  const giftEarnings = useMemo(() => {
    const totals = new Map<string, number>();
    comments.forEach((comment) => {
      if (!comment.isGiftEvent || !comment.giftRecipientUid) return;
      const amount = Number(comment.giftRecipientDiamonds ?? 0);
      totals.set(comment.giftRecipientUid, (totals.get(comment.giftRecipientUid) ?? 0) + amount);
    });
    return totals;
  }, [comments]);

  const visibleComments = useMemo(
    () => comments.filter((c) => !blockedUids.includes(c.uid)),
    [comments, blockedUids]
  );

  const canComment = allowViewerComments || canModerate;
  const giftsAllowed = allowGifts || isOwnerHost || isAdminUser;

  useEffect(() => {
    setGiftTargetUids((current) => {
      const valid = current.filter((uid) => giftTargets.some((t) => t.uid === uid));
      return valid.length === current.length ? current : valid;
    });
  }, [giftTargets]);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  // Gift effect queue — every new gift event in room chat drives an overlay effect
  const [giftFx, setGiftFx] = useState<GiftFx[]>([]);
  const [receivedNotice, setReceivedNotice] = useState<string | null>(null);
  const seenGiftIdRef = useRef<string | null>(null);
  const receivedTimerRef = useRef<number | null>(null);
  const comboRef = useRef<{ giftId: string; uid: string; ts: number; count: number } | null>(null);

  useEffect(() => {
    const giftEvents = comments.filter((c) => c.isGiftEvent);
    const newest = giftEvents[giftEvents.length - 1];
    if (seenGiftIdRef.current === null) {
      seenGiftIdRef.current = newest?.id ?? '';
      return;
    }
    if (!newest) return;
    if (newest.id !== seenGiftIdRef.current) {
      seenGiftIdRef.current = newest.id;
      const gift =
        (newest.giftId ? GIFT_BY_ID.get(newest.giftId) : undefined) ??
        (newest.giftId ? LUCKY_BY_ID[newest.giftId] : undefined) ??
        gifts.find((g) => g.name === newest.giftName);
      if (!gift) return;

      // Let the recipient see exactly how many Diamonds they received.
      if (
        currentUser &&
        newest.giftRecipientUid === currentUser.uid &&
        (newest.giftRecipientDiamonds ?? 0) > 0
      ) {
        setReceivedNotice(
          `+${Number(newest.giftRecipientDiamonds).toLocaleString()} Diamonds`
        );
        if (receivedTimerRef.current) window.clearTimeout(receivedTimerRef.current);
        receivedTimerRef.current = window.setTimeout(() => setReceivedNotice(null), 4500);
      }

      const now = Date.now();
      const prev = comboRef.current;
      const combo =
        prev && prev.giftId === gift.giftId && prev.uid === newest.uid && now - prev.ts < 5000
          ? prev.count + 1
          : 1;
      comboRef.current = { giftId: gift.giftId, uid: newest.uid, ts: now, count: combo };
      setGiftFx((prevFx) => [
        ...prevFx.slice(-3),
        { key: newest.id, gift, senderName: newest.displayName, combo },
      ]);
    }
  }, [comments, gifts, currentUser]);

  useEffect(() => {
    return () => {
      if (receivedTimerRef.current) window.clearTimeout(receivedTimerRef.current);
      if (luckyNoticeTimerRef.current) window.clearTimeout(luckyNoticeTimerRef.current);
    };
  }, []);

  const handleGiftFxExpire = (key: string) => {
    setGiftFx((prev) => prev.filter((f) => f.key !== key));
  };

  /** Show one Lucky result as a brief floating banner (no blocking result page). */
  const showLuckyNotice = (roll: LuckyRoll, diamonds: number, count: number, total: number) => {
    setLuckyNotice({
      multiplier: roll.multiplier,
      coins: roll.senderReturnCoins,
      diamonds,
      tier: roll.tier,
      count,
      total,
      giftId: luckyBox?.giftId,
    });
    if (luckyNoticeTimerRef.current) window.clearTimeout(luckyNoticeTimerRef.current);
    luckyNoticeTimerRef.current = window.setTimeout(() => setLuckyNotice(null), 4200);
  };

  // Each selected guest receives the requested quantity of independent rolls.
  const openLucky = async () => {
    if (!currentUser || luckyBusy || giftBusy || isOfflineSimulated) return;
    if (!giftsAllowed) return;
    if (selectedGiftTargets.length === 0) {
      pushToast('Select guests', 'Choose at least one guest for Lucky gifts.', 'warning');
      return;
    }

    const deliveries = selectedGiftTargets.flatMap((target) =>
      Array.from({ length: luckyQty }, () => target)
    );
    const totalCost = luckyBox.price * deliveries.length;
    if (coinBalance < totalCost) {
      pushToast(
        'Not enough coins',
        `Sending ${luckyQty} Lucky gift${luckyQty === 1 ? '' : 's'} to ${
          selectedGiftTargets.length
        } guest${selectedGiftTargets.length === 1 ? '' : 's'} costs ${totalCost.toLocaleString()} Coins.`,
        'warning'
      );
      return;
    }

    setLuckyBusy(true);
    let opened = 0;
    let failed = 0;
    let won = 0;
    let diamonds = 0;

    try {
      for (let i = 0; i < deliveries.length; i += 1) {
        const target = deliveries[i];
        const rawRoll = rollLucky(luckyBox);
        const roll: LuckyRoll = { ...rawRoll, senderReturnCoins: rawRoll.value, netSenderCoinDelta: rawRoll.value - luckyBox.price };
        const returned = await onSendLuckyGift(room.roomId, luckyBox, roll, target.uid);
        if (returned === null) {
          failed = deliveries.length - i;
          break;
        }
        opened += 1;
        won += roll.senderReturnCoins;
        diamonds += returned;
        showLuckyNotice(roll, returned, opened, deliveries.length);
        if (i < deliveries.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 380));
        }
      }
    } finally {
      setLuckyBusy(false);
      if (opened > 0) {
        const spent = luckyBox.price * opened;
        pushToast(
          failed > 0 ? 'Lucky opened partially' : 'Lucky opened',
          `${opened} opened · won ${won.toLocaleString()} Coins · +${diamonds.toLocaleString()} Diamonds · spent ${spent.toLocaleString()} Coins.${
            failed > 0 ? ` ${failed} could not be opened.` : ''
          }`,
          failed > 0 ? 'warning' : won >= spent ? 'success' : 'info'
        );
      }
    }
  };

  const sendSelectedGifts = async () => {
    if (!selectedGift || !currentUser || giftSelectionBusy || isOfflineSimulated) return;
    if (!giftsAllowed) return;
    if (selectedGiftTargets.length === 0) {
      pushToast('Select guests', 'Choose at least one guest to receive this gift.', 'warning');
      return;
    }
    if (coinBalance < selectedGiftTotal) {
      pushToast(
        'Not enough coins',
        `Sending ${selectedGift.name} to ${selectedGiftTargets.length} guest${
          selectedGiftTargets.length === 1 ? '' : 's'
        } costs ${selectedGiftTotal.toLocaleString()} Coins.`,
        'warning'
      );
      return;
    }

    setGiftBusy(true);
    try {
      await onSendGift(
        room.roomId,
        selectedGift,
        selectedGiftTargets.map((target) => target.uid)
      );
    } finally {
      setGiftBusy(false);
    }
  };

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [comments.length]);

  // Room join notification: every signed-in viewer announces themselves once.
  const joinNoticeRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser || isOwnerHost || isOfflineSimulated) return;
    if (joinNoticeRef.current === room.roomId) return;
    joinNoticeRef.current = room.roomId;
    void postRoomMessageDoc(room.roomId, currentUser, 'joined', {
      kind: 'join',
      level: myLevel,
    });
  }, [currentUser, isOwnerHost, isOfflineSimulated, room.roomId, myLevel]);

  const spawnLikeHearts = (count: number) => {    if (count <= 0) return;
    const items: FloatingLike[] = Array.from({ length: count }, () => ({
      id: `like_${Date.now()}_${floatingLikeSeqRef.current++}`,
      offset: Math.round(Math.random() * 30) - 15,
      rotate: Math.round(Math.random() * 44) - 22,
    }));
    setFloatingLikes((prev) => [...prev.slice(-12), ...items]);
    window.setTimeout(() => {
      setFloatingLikes((prev) =>
        prev.filter((f) => !items.some((item) => item.id === f.id))
      );
    }, 1600);
  };

  const refreshDevices = async () => {
    const { cameras, mics } = await listMediaDevices();
    setCameraDevices(cameras);
    setMicDevices(mics);
  };

  // Real connected viewers: viewers keep one signaling doc in rtc/{uid} while
  // they receive the stream, so this list is a live presence feed.
  useEffect(() => {
    if (!currentUser || isOfflineSimulated) {
      setViewerUids([]);
      return;
    }
    return subscribeRoomPresence(room.roomId, setViewerUids);
  }, [room.roomId, currentUser?.uid, isOfflineSimulated]);

  // Real-time likes: the client sums every viewer's additive counter doc.
  useEffect(() => {
    if (isOfflineSimulated) return;
    return subscribeRoomLikes(room.roomId, (total) => {
      setLikeServerTotal(total);
      const prev = lastServerLikeTotalRef.current;
      lastServerLikeTotalRef.current = total;
      if (prev !== null && total > prev) {
        spawnLikeHearts(Math.min(3, total - prev));
      }
    });
  }, [room.roomId, isOfflineSimulated]);

  // Camera / microphone device lists; refresh after permission and on hot-plug.
  useEffect(() => {
    void refreshDevices();
    if (!navigator.mediaDevices?.addEventListener) return;
    const onChange = () => void refreshDevices();
    navigator.mediaDevices.addEventListener('devicechange', onChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean up local WebRTC media when leaving or losing publisher role
  const stopLocalMedia = () => {
    if (mediaHandleRef.current) {
      mediaHandleRef.current.stop();
      mediaHandleRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setMediaActive(false);
    setAudioLevel(0);
  };

  useEffect(() => {
    return () => {
      if (mediaHandleRef.current) {
        mediaHandleRef.current.stop();
        mediaHandleRef.current = null;
      }
      if (likeFlushTimerRef.current) window.clearTimeout(likeFlushTimerRef.current);
    };
  }, [room.roomId]);

  useEffect(() => {
    if (!canPublishLocalMedia && mediaActive) {
      stopLocalMedia();
    }
  }, [canPublishLocalMedia, mediaActive]);

  const applyMediaPrefs = async (patch: Partial<LiveMediaPrefs>, restart = true) => {
    const next = { ...mediaPrefs, ...patch };
    setMediaPrefs(next);
    saveMediaPrefs(next);
    if (restart && mediaActive) {
      await startOrRestartMedia(cameraFacing, next);
    }
  };

  const startOrRestartMedia = async (
    facing: 'Front' | 'Rear',
    prefsOverride?: LiveMediaPrefs
  ) => {
    const prefs = prefsOverride ?? mediaPrefs;
    setMediaError(null);
    setMediaStarting(true);
    stopLocalMedia();
    try {
      const handle = await startLocalMediaCapture({
        mode: room.mode,
        facingMode: facing === 'Front' ? 'user' : 'environment',
        cameraDeviceId: prefs.cameraId || undefined,
        micDeviceId: prefs.micId || undefined,
        quality: prefs.quality,
        noiseSuppression: prefs.noiseSuppression,
        echoCancellation: prefs.echoCancellation,
        onAudioLevel: (lvl) => setAudioLevel(lvl),
      });
      handle.setAudioMuted(micMuted);
      handle.setVideoEnabled(!cameraOff);
      mediaHandleRef.current = handle;
      setMediaActive(true);
      setMediaVersion((v) => v + 1);
      if (videoRef.current) {
        videoRef.current.srcObject = handle.stream;
      }
      void refreshDevices();
    } catch (err) {
      // A stale saved deviceId should not brick capture — retry once with the
      // default device before surfacing the error.
      const staleDevice =
        (prefs.cameraId || prefs.micId) &&
        err instanceof Error &&
        ['OverconstrainedError', 'NotFoundError', 'DevicesNotFoundError'].includes(err.name);
      if (staleDevice) {
        const cleared = { ...prefs, cameraId: '', micId: '' };
        setMediaPrefs(cleared);
        saveMediaPrefs(cleared);
        try {
          const handle = await startLocalMediaCapture({
            mode: room.mode,
            facingMode: facing === 'Front' ? 'user' : 'environment',
            quality: cleared.quality,
            noiseSuppression: cleared.noiseSuppression,
            echoCancellation: cleared.echoCancellation,
            onAudioLevel: (lvl) => setAudioLevel(lvl),
          });
          handle.setAudioMuted(micMuted);
          handle.setVideoEnabled(!cameraOff);
          mediaHandleRef.current = handle;
          setMediaActive(true);
          setMediaVersion((v) => v + 1);
          if (videoRef.current) videoRef.current.srcObject = handle.stream;
          void refreshDevices();
          return;
        } catch (retryErr) {
          setMediaError(describeMediaError(retryErr));
        }
      } else {
        setMediaError(describeMediaError(err));
      }
      setMediaActive(false);
    } finally {
      setMediaStarting(false);
    }
  };

  useEffect(() => {
    if (mediaActive && videoRef.current && mediaHandleRef.current) {
      videoRef.current.srcObject = mediaHandleRef.current.stream;
    }
  }, [mediaActive, cameraOff]);

  // Auto-start camera/mic once when the host or a seated guest enters the room
  const autoStartedRef = useRef(false);
  useEffect(() => {
    autoStartedRef.current = false;
  }, [room.roomId]);
  useEffect(() => {
    if (
      !canPublishLocalMedia ||
      mediaActive ||
      autoStartedRef.current ||
      isOfflineSimulated
    ) {
      return;
    }
    autoStartedRef.current = true;
    void startOrRestartMedia(cameraFacing);
  }, [canPublishLocalMedia, mediaActive, isOfflineSimulated, room.roomId]);

  // Always call client.leave() on unmount, page hide and Android backgrounding
  // so Agora RTC sessions never leak between rooms or app pauses.
  useEffect(() => {
    const leaveAgora = () => {
      appPausedRef.current = true;
      const handle = agoraHandleRef.current;
      agoraHandleRef.current = null;
      if (handle) {
        void handle.disconnect();
        setAgoraConnected(false);
      }
    };
    const resumeAgora = () => {
      appPausedRef.current = false;
      setAppResumeTick((t) => t + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leaveAgora();
      else resumeAgora();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', leaveAgora);
    window.addEventListener('beforeunload', leaveAgora);
    window.addEventListener('addabuzz:app-pause', leaveAgora);
    window.addEventListener('addabuzz:app-resume', resumeAgora);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', leaveAgora);
      window.removeEventListener('beforeunload', leaveAgora);
      window.removeEventListener('addabuzz:app-pause', leaveAgora);
      window.removeEventListener('addabuzz:app-resume', resumeAgora);
      leaveAgora();
    };
  }, []);

  // Connect to Agora RTC when the backend mints a token; otherwise fall back
  // to Firestore-signaled P2P WebRTC. No LiveKit / default SFU routing.
  const mySeatUid = mySeat?.occupantUid;
  const agoraRole: 'host' | 'guest' | 'viewer' = isOwnerHost
    ? 'host'
    : mySeatUid
      ? 'guest'
      : 'viewer';
  const agoraUserId = currentUser?.uid ?? '';
  const knownAgoraUids = useMemo(() => {
    const map: Record<string, number> = {};
    const add = (uid?: string | null) => {
      if (uid) map[uid] = toAgoraUid(uid);
    };
    add(room.hostUid);
    add(currentUser?.uid);
    seats.forEach((seat) => add(seat.occupantUid));
    return map;
  }, [room.hostUid, currentUser?.uid, seats]);
  const knownAgoraUidsRef = useRef(knownAgoraUids);
  knownAgoraUidsRef.current = knownAgoraUids;

  useEffect(() => {
    if (!agoraUserId || room.status !== 'LIVE' || isOfflineSimulated || appPausedRef.current) {
      setAgoraConnected(false);
      setRtcMode('checking');
      return;
    }

    let cancelled = false;
    let handle: AgoraRoomHandle | null = null;
    setAgoraConnected(false);
    setRtcMode('checking');

    (async () => {
      const session = await requestMediaSessionToken({
        roomId: room.roomId,
        uid: agoraUserId,
        displayName: currentUser?.displayName || currentUser?.username || agoraUserId,
        role: agoraRole,
      });
      if (cancelled) return;

      if (
        session.mode === 'agora' &&
        session.appId &&
        session.channel &&
        session.uid !== null
      ) {
        try {
          handle = await connectAgoraRoom({
            appId: session.appId,
            channel: session.channel,
            token: session.token,
            uid: session.uid,
            selfFirebaseUid: agoraUserId,
            hostFirebaseUid: room.hostUid,
            knownAgoraUids: knownAgoraUidsRef.current,
            onHostStream: (stream) => {
              if (!cancelled && !isOwnerHost) setRemoteStream(stream);
            },
            onGuestStream: (uid, stream) => {
              if (cancelled) return;
              setGuestStreams((prev) => {
                const next = { ...prev };
                if (stream) next[uid] = stream;
                else delete next[uid];
                return next;
              });
            },
            onPeerCount: (count) => {
              if (!cancelled && isOwnerHost) setPeerCount(count);
            },
            onBroadcastState: (state) => {
              if (!cancelled) setBroadcastState(state);
            },
          });
          if (cancelled || appPausedRef.current || document.visibilityState === 'hidden') {
            await handle.disconnect();
            return;
          }
          agoraHandleRef.current = handle;
          setRtcMode('agora');
          setAgoraConnected(true);
          return;
        } catch {
          // Fall back to Firestore-signaled P2P if Agora join fails
        }
      }

      if (!cancelled) {
        agoraHandleRef.current = null;
        setAgoraConnected(false);
        setRtcMode('p2p');
      }
    })();

    return () => {
      cancelled = true;
      setAgoraConnected(false);
      if (agoraHandleRef.current === handle) {
        agoraHandleRef.current = null;
      }
      void handle?.disconnect();
    };
  }, [
    agoraUserId,
    agoraRole,
    currentUser?.displayName,
    currentUser?.username,
    room.roomId,
    room.hostUid,
    room.status,
    isOfflineSimulated,
    isOwnerHost,
    mySeatUid,
    reconnectTick,
    appResumeTick,
  ]);

  // Auto-reconnect when the Agora connection drops mid-room: bounded attempts
  // (3) with backoff, then the manual "Tap to reconnect" banner stays. Never
  // reconnect while the app is backgrounded.
  const autoReconnectRef = useRef(0);
  useEffect(() => {
    if (broadcastState !== 'ended') {
      autoReconnectRef.current = 0;
      return;
    }
    if (
      rtcMode !== 'agora' ||
      room.status !== 'LIVE' ||
      isOfflineSimulated ||
      appPausedRef.current ||
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    if (autoReconnectRef.current >= 3) return;
    const attempt = (autoReconnectRef.current += 1);
    const timer = window.setTimeout(() => setReconnectTick((t) => t + 1), 1500 * attempt);
    return () => window.clearTimeout(timer);
  }, [broadcastState, rtcMode, room.status, isOfflineSimulated, reconnectTick]);

  // Publish or unpublish local camera/mic stream on the active Agora connection
  useEffect(() => {
    if (rtcMode !== 'agora' || !agoraConnected) return;
    const handle = agoraHandleRef.current;
    if (!handle) return;
    const stream =
      canPublishLocalMedia && mediaActive && room.status === 'LIVE' && !isOfflineSimulated
        ? (mediaHandleRef.current?.stream ?? null)
        : null;
    void handle.publishStream(stream);
    void handle.setAudioMuted(micMuted);
    void handle.setVideoEnabled(cameraOff);
  }, [
    rtcMode,
    agoraConnected,
    canPublishLocalMedia,
    mediaActive,
    mediaVersion,
    micMuted,
    cameraOff,
    room.status,
    isOfflineSimulated,
  ]);

  // Host: broadcast the local stream to every viewer over WebRTC (P2P fallback)
  useEffect(() => {
    if (rtcMode !== 'p2p') return;
    if (!isOwnerHost || !mediaActive || room.status !== 'LIVE' || isOfflineSimulated) {
      setPeerCount(0);
      return;
    }
    const stream = mediaHandleRef.current?.stream;
    if (!stream) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    startHostBroadcast(room.roomId, stream, setPeerCount).then((stop) => {
      if (cancelled) { stop(); return; }
      cleanup = stop;
    });
    return () => {
      cancelled = true;
      cleanup?.();
      setPeerCount(0);
    };
  }, [rtcMode, isOwnerHost, mediaActive, isOfflineSimulated, room.roomId, room.status]);

  // Seated guest: broadcast the local stream to every viewer over WebRTC (P2P fallback)
  useEffect(() => {
    if (rtcMode !== 'p2p') return;
    if (!mySeatUid || !mediaActive || room.status !== 'LIVE' || isOfflineSimulated) return;
    const stream = mediaHandleRef.current?.stream;
    if (!stream) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    startGuestBroadcast(room.roomId, mySeatUid, stream).then((stop) => {
      if (cancelled) { stop(); return; }
      cleanup = stop;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [rtcMode, mySeatUid, mediaActive, isOfflineSimulated, room.roomId, room.status]);

  // Everyone except the host receives the host's live stream; every signed-in
  // participant (host, guests, viewers) receives each other guest's stream.
  const receivesHost = Boolean(currentUser) && !isOwnerHost;
  const isParticipant = Boolean(currentUser);
  const viewerUid = currentUser?.uid;
  const retryAttemptsRef = useRef(0);
  useEffect(() => {
    retryAttemptsRef.current = 0;
  }, [room.roomId]);
  useEffect(() => {
    if (rtcMode !== 'p2p') return;
    if (!receivesHost || !viewerUid || room.status !== 'LIVE' || isOfflineSimulated) {
      setRemoteStream(null);
      return;
    }
    let retryTimer: number | undefined;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    joinViewerStream(
      room.roomId,
      viewerUid,
      (stream) => {
        if (stream) retryAttemptsRef.current = 0;
        setRemoteStream(stream);
      },
      (state) => {
        setBroadcastState(state);
        if (state === 'ended' && retryAttemptsRef.current < 4) {
          retryAttemptsRef.current += 1;
          retryTimer = window.setTimeout(() => setReconnectTick((t) => t + 1), 3000);
        }
      }
    ).then((leave) => {
      if (cancelled) { leave(); return; }
      cleanup = leave;
    });
    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      cleanup?.();
    };
  }, [rtcMode, receivesHost, viewerUid, room.roomId, room.status, isOfflineSimulated, reconnectTick]);

  // A host without camera/mic never publishes a stream — don't wait forever.
  const waitingForHostStream =
    receivesHost && !remoteStream && room.status === 'LIVE' && !isOfflineSimulated;
  const [hostStreamWaitExpired, setHostStreamWaitExpired] = useState(false);
  useEffect(() => {
    if (!waitingForHostStream) {
      setHostStreamWaitExpired(false);
      return;
    }
    const timer = window.setTimeout(() => setHostStreamWaitExpired(true), 15000);
    return () => window.clearTimeout(timer);
  }, [waitingForHostStream]);

  // Receive each seated guest's live stream for the seat tiles
  const guestUidsKey = useMemo(
    () =>
      seats
        .filter(
          (s) => s.status === 'OCCUPIED' && s.occupantUid && s.occupantUid !== viewerUid
        )
        .map((s) => s.occupantUid as string)
        .join(','),
    [seats, viewerUid]
  );
  useEffect(() => {
    if (rtcMode !== 'p2p') return;
    if (!isParticipant || !viewerUid || room.status !== 'LIVE' || isOfflineSimulated) {
      setGuestStreams({});
      return;
    }
    const uids = guestUidsKey ? guestUidsKey.split(',') : [];
    const leaves: Array<() => void> = [];
    let cancelled = false;
    uids.forEach((uid) => {
      joinGuestStream(
        room.roomId,
        uid,
        viewerUid,
        (stream) => {
          setGuestStreams((prev) => {
            const next = { ...prev };
            if (stream) next[uid] = stream;
            else delete next[uid];
            return next;
          });
        },
        () => {}
      ).then((leave) => {
        if (cancelled) { leave(); return; }
        leaves.push(leave);
      });
    });
    return () => {
      cancelled = true;
      leaves.forEach((l) => l());
      setGuestStreams({});
    };
  }, [rtcMode, isParticipant, viewerUid, room.roomId, room.status, isOfflineSimulated, guestUidsKey]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el) {
      el.srcObject = remoteStream;
      // The element carries the remote audio; retry when autoplay is blocked.
      attemptMediaPlay(el);
    }
  }, [remoteStream, room.mode, remoteMuted]);

  const handleToggleMic = () => {
    if (!mediaActive) {
      void startOrRestartMedia(cameraFacing);
      return;
    }
    const next = !micMuted;
    setMicMuted(next);
    mediaHandleRef.current?.setAudioMuted(next);
  };

  const handleToggleCamera = () => {
    if (!canPublishLocalMedia || room.mode === 'AUDIO') return;
    if (!mediaActive) {
      // Camera "on" while capture is stopped must actually start the device,
      // not just flip a flag on a dead stream.
      setCameraOff(false);
      void startOrRestartMedia(cameraFacing);
      return;
    }
    const next = !cameraOff;
    setCameraOff(next);
    mediaHandleRef.current?.setVideoEnabled(!next);
  };

  const handleSwitchCamera = () => {
    const next = cameraFacing === 'Front' ? 'Rear' : 'Front';
    setCameraFacing(next);
    const cleared = { ...mediaPrefs, cameraId: '' };
    if (mediaPrefs.cameraId) {
      setMediaPrefs(cleared);
      saveMediaPrefs(cleared);
    }
    if (mediaActive && room.mode !== 'AUDIO') {
      void startOrRestartMedia(next, cleared);
    }
  };

  // Multi-guest: the chat input stays hidden until the Chat option is tapped.
  const [chatInputOpen, setChatInputOpen] = useState(false);
  // Focus-based keyboard detection: reliable even when the WebView is in
  // interactive-widget=overlays-content mode and the visual viewport does not
  // shrink. Combined with the visualViewport height drop below.
  const [chatInputFocused, setChatInputFocused] = useState(false);
  useEffect(() => {
    // The input unmounts when chat closes; make sure the focus flag cannot
    // stay stuck and keep the action bar hidden forever.
    if (!chatInputOpen) setChatInputFocused(false);
  }, [chatInputOpen]);
  const [liveViewport, setLiveViewport] = useState<{ height: number; offsetTop: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      if (viewport) {
        setLiveViewport({ height: viewport.height, offsetTop: viewport.offsetTop });
      } else {
        // Fallback for browsers without VisualViewport API (Firefox desktop, older Safari)
        setLiveViewport({ height: window.innerHeight, offsetTop: window.scrollY });
      }
    };
    update();
    if (viewport) {
      viewport.addEventListener('resize', update);
      viewport.addEventListener('scroll', update);
      return () => {
        viewport.removeEventListener('resize', update);
        viewport.removeEventListener('scroll', update);
      };
    } else {
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update);
      };
    }
  }, []);
  const focusChat = () => {
    if (boardTab !== 'chat') setBoardTab('chat');
    // Chat must win over the floating gift/game boards, otherwise the tray
    // keeps covering the chat it just opened.
    if (showGiftTray) {
      setShowGiftTray(false);
    }
    if (!isSolo) setChatInputOpen((open) => !open);
    window.setTimeout(() => chatInputRef.current?.focus(), 60);
  };

  const likeTotal = likeServerTotal + likeLocalPending;

  const flushLikes = async () => {
    likeFlushTimerRef.current = null;
    const delta = pendingLikesRef.current;
    pendingLikesRef.current = 0;
    if (!currentUser || delta <= 0) return;
    try {
      await sendRoomLikesDoc(room.roomId, currentUser.uid, Math.min(delta, 500));
      setLikeLocalPending((n) => Math.max(0, n - delta));
    } catch {
      setLikeLocalPending(0);
    }
  };

  const handleLike = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (isOfflineSimulated) return;
    setLikeLocalPending((n) => n + 1);
    spawnLikeHearts(1);
    pendingLikesRef.current += 1;
    if (likeFlushTimerRef.current === null) {
      likeFlushTimerRef.current = window.setTimeout(() => void flushLikes(), 700);
    }
  };

  const handleKickViewer = (viewerUid: string) => {
    if (kickTargetUid !== viewerUid) {
      setKickTargetUid(viewerUid);
      return;
    }
    setKickTargetUid(null);
    onKickViewer(room.roomId, viewerUid);
    setViewerUids((prev) => prev.filter((uid) => uid !== viewerUid));
  };

  const occupiedCount = seats.filter((s) => s.status === 'OCCUPIED').length;

  // Real connected viewers with their public profiles resolved where possible.
  const viewerProfiles = useMemo(() => {
    const byUid = new Map<string, UserProfile>();
    users.forEach((u) => byUid.set(u.uid, u));
    return viewerUids.map((uid) => {
      const profile = byUid.get(uid);
      const comment = comments.find((c) => c.uid === uid);
      return {
        uid,
        profile,
        displayName: profile?.displayName ?? comment?.displayName ?? 'Viewer',
        username: profile?.username ?? comment?.username ?? `viewer_${uid.slice(0, 6)}`,
        avatarColor: profile?.avatarColor ?? '#6366F1',
        avatarUrl: profile?.avatarUrl,
      };
    });
  }, [viewerUids, users, comments]);

  const formatDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleSubmitChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!canComment) return;
    if (!chatInput.trim() || isOfflineSimulated || sendingChat) return;
    const text = chatInput.trim();
    setChatInput('');
    setSendingChat(true);
    try {
      await onSendComment(room.roomId, text);
    } finally {
      setSendingChat(false);
    }
  };

  // Join/activity feed name tap: resolve the speaker by uid first, then by
  // their seat occupant, then by exact display name before giving up.
  const openProfileFromComment = (comment: RoomComment) => {
    const byUid =
      users.find((u) => u.uid === comment.uid) ??
      (currentUser && currentUser.uid === comment.uid ? currentUser : undefined);
    const seatOccupant = seats.find(
      (s) => s.occupantUid === comment.uid || s.occupantName === comment.displayName
    );
    const bySeat = seatOccupant?.occupantUid
      ? users.find((u) => u.uid === seatOccupant.occupantUid)
      : undefined;
    const normalized = comment.displayName.trim().toLowerCase();
    const byName = users.find((u) => u.displayName.trim().toLowerCase() === normalized);
    const profile = byUid ?? bySeat ?? byName;
    if (!profile) {
      pushToast('Profile unavailable', `Could not find ${comment.displayName}.`, 'warning');
      return;
    }
    onOpenProfile(profile);
  };

  const hasRemoteVideo = Boolean(remoteStream) && room.mode !== 'AUDIO';
  // Without an active capture there is no video/mic, even if the flags were never flipped.
  const cameraInactive = !mediaActive || cameraOff;
  const micInactive = !mediaActive || micMuted;
  const showLocalVideo =
    mediaActive && room.mode !== 'AUDIO' && !cameraOff && isOwnerHost;
  const showVideoFeed = showLocalVideo || hasRemoteVideo;
  const showCoverImage = !showVideoFeed && room.mode !== 'AUDIO' && !cameraOff;
  const hostSpeaking = isOwnerHost
    ? mediaActive && !micMuted && audioLevel > 10
    : !micMuted && (mediaActive ? audioLevel > 10 : true);

  // Never claim LIVE unless the actual media path is up: the host is capturing
  // and publishing, or the viewer has a connected peer stream.
  const viewerStreamLive = broadcastState === 'live' || Boolean(remoteStream);
  const streamIsLive = isOwnerHost ? mediaActive : viewerStreamLive;
  const statusBadge = streamIsLive
    ? {
        label: 'LIVE',
        className:
          'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-[0_4px_18px_-6px_rgba(244,63,94,0.85)]',
      }
    : isOwnerHost
      ? mediaStarting
        ? { label: 'STARTING', className: 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/40' }
        : { label: 'OFF AIR', className: 'bg-white/[0.06] text-slate-200 ring-1 ring-white/10' }
      : broadcastState === 'ended'
        ? { label: 'STREAM ENDED', className: 'bg-slate-600 text-white' }
        : hostStreamWaitExpired
          ? { label: 'LIVE · CHAT', className: 'bg-white/[0.06] text-slate-100 ring-1 ring-white/10' }
          : {
              label: 'CONNECTING',
              className: 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/40 animate-pulse',
            };

  // The Host seat's circle only clips when it actually shows video; otherwise
  // the profile frame artwork (drawn outside the avatar box) must stay visible.
  const hostSeatShowsVideo =
    isSolo &&
    room.mode !== 'AUDIO' &&
    ((isOwnerHost && mediaActive && !cameraOff) || Boolean(remoteStream));

  // Staged row plans per capacity (Poppo-style): top rows hold fewer, larger
  // seats and the bottom row packs the rest. The host is a 2x2 tile occupying
  // the first two columns of the first two rows.
  //   8  → 4 + 4            (6-column grid)
  //   12 → 3 + 3 + 6        (6-column grid)
  //   16 → 5 + 5 + 6        (8-column grid)
  //   24 → 6 + 6 + 6 + 6    (8-column grid)
  // Numbers are column spans: 2 = a double-wide seat.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageLayout, setStageLayout] = useState({ cols: 6, rowH: 110, tile: 90, gap: 8 });
  // Compact chrome for dense rooms - deterministic (capacity only), so labels
  // never appear/disappear as the layout re-measures.
  const compactStage = seats.length > 10;
  // On-screen keyboard shrinks the visual viewport: soften the 3D tilt and
  // scale the whole stage instead of letting the seat rows collapse.
  const viewportKeyboard = Boolean(
    liveViewport && window.innerHeight - liveViewport.height > 140
  );
  const keyboardOpen = chatInputFocused || viewportKeyboard;

  const seatPlan = useMemo(() => {
    const guests = seats.length;
    if (guests === 8)
      return { colCount: 6, rows: [[1, 1, 1, 1], [1, 1, 1, 1]] };
    if (guests === 12)
      return {
        colCount: 6,
        rows: [[1, 1, 2], [1, 1, 2], [1, 1, 1, 1, 1, 1]],
      };
    if (guests === 14)
      return {
        colCount: 6,
        rows: [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1, 1, 1]],
      };
    if (guests === 16)
      return {
        colCount: 8,
        rows: [[1, 1, 1, 1, 2], [1, 1, 1, 1, 2], [1, 1, 1, 1, 2, 2]],
      };
    if (guests === 20)
      return {
        colCount: 8,
        rows: [[1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1]],
      };
    // Fallback for non-standard capacities: even rows of up to 6.
    const colCount = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(guests))));
    const rows: number[][] = [];
    let left = guests;
    while (left > 0) {
      const take = Math.min(colCount, left);
      rows.push(Array.from({ length: take }, () => 1));
      left -= take;
    }
    return { colCount, rows };
  }, [seats.length]);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 380,
    height: 420,
  });
  // Last stage height from before the keyboard opened: keeps the ring geometry
  // stable (no squishing) while the keyboard shrinks the viewport.
  const stageHeightClosedRef = useRef(0);
  // Locked seat-stage layer: while the keyboard is open the stage keeps the
  // pre-keyboard height so seats never rescale or shift - the shorter stage
  // just clips the lower rows. The chat input lives in its own layer below,
  // so it stays above the keyboard independently.
  const lockedStageH = keyboardOpen
    ? Math.max(stageSize.height, stageHeightClosedRef.current)
    : stageSize.height;
  // No scaling: a scale change made every seat move at once when the
  // keyboard opened. Seats now stay exactly in place.
  const stageScale = 1;

  // Three visually distinct 3D seat presets (8-seat boardroom ring, 14-seat
  // two-tier VIP lounge, 20-seat multi-tier amphitheater) with the Host
  // anchored cleanly in the center and all seats kept inside safe mobile bounds.
  useMemo(() => {
    const count = Math.max(1, seats.length);
    const maxSeatByMode = count >= 20 ? 58 : count >= 14 ? 70 : 74;
    const w = Math.max(240, stageSize.width);
    if (!keyboardOpen) stageHeightClosedRef.current = stageSize.height;
    const h = Math.max(240, lockedStageH);

    const topSafePx = 8;
    const bottomSafePx = 14;
    const usableH = Math.max(180, h - topSafePx - bottomSafePx);
    const cyPct = ((topSafePx + usableH / 2) / h) * 100;

    const approxSeat = Math.min(maxSeatByMode, Math.floor(Math.min(w, usableH) * 0.2));
    const rxApprox = Math.max(64, w / 2 - approxSeat * 0.6);
    const ryApprox = Math.max(58, usableH / 2 - approxSeat * 0.68);
    const approxPerimeter = Math.PI * (rxApprox + ryApprox);
    const maxSeatBySpacing = Math.floor((approxPerimeter / count) * 0.74);

    // For 14-seat (2 tiers of 7) and 20-seat (8 + 6 + 6), width per row also constrains seat size.
    const maxColsInTier = count >= 20 ? 8 : 4;
    const maxSeatByRowWidth = Math.floor((w * 0.9) / maxColsInTier - 4);
    const seatPx = Math.max(36, Math.min(maxSeatByMode, maxSeatBySpacing, maxSeatByRowWidth));

    const seatHalfW = seatPx * 0.56;
    const seatHalfH = seatPx * 0.62 + 12;
    const rxPx = Math.max(60, w / 2 - seatHalfW - 6);
    const ryPx = Math.max(56, usableH / 2 - seatHalfH);
    const finalRxPct = Math.min(count === 8 ? 46 : 44, Math.max(22, (rxPx / w) * 100));
    const finalRyPct = Math.min(count === 8 ? 43 : 40, Math.max(20, (ryPx / h) * 100));

    const positions = seats.map((_, i) => {
      // 14-Seat VIP Lounge: two-tier curved arc (upper 7, lower 7)
      if (count === 14) {
        const isUpper = i < 7;
        const rowIdx = isUpper ? i : i - 7;
        const cols = 7;
        const t = (rowIdx / (cols - 1)) * 2 - 1; // -1 .. +1
        const x = 50 + t * Math.min(42, finalRxPct);
        const arcLift = (1 - t * t) * 5;
        const y = isUpper
          ? cyPct - Math.min(28, finalRyPct * 0.72) - arcLift
          : cyPct + Math.min(28, finalRyPct * 0.72) + arcLift * 0.6;
        return {
          angle: 0,
          x,
          y,
          rotY: -t * 14,
          depth: isUpper ? -18 : 22,
        };
      }

      // 24-Seat Grand Amphitheater: 3 tiers (8 top, 8 middle, 8 bottom)
      if (count === 24) {
        const tierIdx = Math.floor(i / 8);
        const colIdx = i % 8;
        const t = (colIdx / 7) * 2 - 1;
        const x = 50 + t * Math.min(43, finalRxPct);
        const yOffsets = [
          -Math.min(32, finalRyPct * 0.88),
          0,
          Math.min(32, finalRyPct * 0.88),
        ];
        const y = cyPct + yOffsets[tierIdx] - (1 - t * t) * (tierIdx === 0 ? 4 : 0);
        return {
          angle: 0,
          x,
          y,
          rotY: -t * 12,
          depth: tierIdx === 0 ? -24 : tierIdx === 1 ? 0 : 24,
        };
      }

      // 8-Seat Boardroom (and fallback): circular/elliptical ring around central table.
      // Half-step offset keeps no seat directly above the Host, so the Host name
      // label never overlaps Seat 1. The ring is static (no auto-rotation).
      const angle = -Math.PI / 2 + Math.PI / count + ((Math.PI * 2) / count) * i;
      return {
        angle,
        x: 50 + Math.cos(angle) * finalRxPct,
        y: cyPct + Math.sin(angle) * finalRyPct,
        rotY: -Math.cos(angle) * 14,
        depth: Math.sin(angle) * 28,
      };
    });

    return { ringPositions: positions, ringSeatPx: seatPx, ringCyPct: cyPct };
  }, [seats, stageSize.width, stageSize.height, keyboardOpen]);
  // Normalized guest list: the Host lives ONLY in the host slot and guest
  // slots are unique by seatNumber. The room capacity includes the Host
  // (7 -> Host + 6 guests, 15 -> Host + 14, 24 -> Host + 23), but a real
  // occupant is never hidden: if someone sits beyond capacity-1, their slot
  // is kept as well.
  const guestSeats = useMemo(() => {
    const byNumber = new Map<number, GuestSeat>();
    seats.forEach((seat) => {
      if (seat.occupantUid === host.uid) return; // host renders in its own slot
      if (!byNumber.has(seat.seatNumber)) byNumber.set(seat.seatNumber, seat);
    });
    const knownCapacity = room.seatCount && room.seatCount > 0 ? room.seatCount : 0;
    const occupiedMax = Array.from(byNumber.values()).reduce(
      (max, seat) => (seat.occupantUid ? Math.max(max, seat.seatNumber) : max),
      0
    );
    // Never truncate: every seat the room has (array entries, declared capacity
    // or an occupant beyond both) renders. The Host keeps its own slot on top.
    const total = Math.max(seats.length, knownCapacity, occupiedMax, 1);
    return Array.from(
      { length: total },
      (_, i) =>
        byNumber.get(i + 1) ?? ({ seatNumber: i + 1, status: 'AVAILABLE' as const } as GuestSeat)
    );
  }, [seats, host.uid, room.seatCount]);
  // Grid cells for the unified stage, driven by the shared Royal Neon Lounge
  // layout: 7 seats -> 4 columns, 15 -> 4, 24 -> 6 (Host + 23 guests = 24
  // cells = exactly 6 columns x 4 rows, no stranded bottom row).
  const royalLayout = getRoomSeatLayout(guestSeats.length);
  const stageCols = royalLayout.gridCols;
  const stageRows = Math.max(1, Math.ceil((guestSeats.length + 1) / stageCols));
  const stageCellW = Math.floor((stageSize.width - 24) / stageCols);
  // Rows share the stage exactly (gaps included) so no seat can fall below
  // the fold behind the chat layer.
  const stageRowGap = royalLayout.capacity >= 15 ? 8 : 12;
  const stageCellH = Math.floor(
    (lockedStageH - (stageRows - 1) * stageRowGap) / stageRows
  );
  // One shared circle diameter for Host, occupied guests and empty seats,
  // capped per capacity (7: 76px, 15: 58px, 24: 46px) so dense rooms fit.
  // Fixed seat diameter per capacity: it depends only on the room width (which
  // changes on rotation), never on measured height - so seats can never move or
  // resize as a group when the keyboard, chat or messages change the layout.
  const stageSeatCirclePx = Math.max(
    24,
    Math.min(royalLayout.seatMaxPx, stageCellW - 8)
  );
  const stageTiny = stageSeatCirclePx < 64;

  useEffect(() => {
    if (isSolo) return;
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const width = Math.max(0, el.clientWidth - padX - 1);
      const height = Math.max(0, el.clientHeight - padY - 1);
      if (width < 80 || height < 80) return;
      setStageSize({ width, height });
      const rows = Math.max(1, seatPlan.rows.length);
      const gap = 8;
      // Rows stretch to fill the stage height (bounded) so no dead band is
      // left below the seats.
      const rowH = Math.max(
        64,
        Math.min(124, Math.floor((height - (rows - 1) * gap) / rows))
      );
      const colW = (width - (seatPlan.colCount - 1) * gap) / seatPlan.colCount;
      setStageLayout({
        cols: seatPlan.colCount,
        rowH,
        tile: Math.max(28, Math.floor(Math.min(colW, rowH))),
        gap,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isSolo, boardTab, seatPlan]);

  // Gradient-ring icon badges for the seat tiles.
  const seatBadgeTone = {
    gold: {
      ring: 'from-amber-200/95 via-yellow-400/55 to-amber-600/85',
      glow: 'shadow-[0_8px_24px_-8px_rgba(251,191,36,0.75)]',
      icon: 'text-amber-100',
    },
    violet: {
      ring: 'from-violet-400/90 via-fuchsia-400/50 to-sky-400/80',
      glow: 'shadow-[0_8px_22px_-8px_rgba(168,85,247,0.85)]',
      icon: 'text-violet-100',
    },
    amber: {
      ring: 'from-amber-300/80 via-orange-400/40 to-amber-500/70',
      glow: 'shadow-[0_8px_22px_-8px_rgba(245,158,11,0.6)]',
      icon: 'text-amber-200',
    },
    sky: {
      ring: 'from-sky-300/90 via-cyan-400/50 to-sky-500/80',
      glow: 'shadow-[0_8px_22px_-8px_rgba(56,189,248,0.75)]',
      icon: 'text-sky-100',
    },
    slate: {
      ring: 'from-white/35 via-white/[0.1] to-white/25',
      glow: '',
      icon: 'text-slate-300',
    },
  } as const;

  // Back from a live board returns to the Live Room Games selection page.
  const backToGames = () => {
    setBoardTab('chat');
    setShowGamesModal(true);
  };

  // Boards are shared between the solo dock and the multi-guest stage area.
  const gameBoardContent = !currentUser ? (
    <button
      type="button"
      onClick={onOpenAuth}
      className="block w-full px-3 py-4 text-left"
    >
      <span className="text-xs font-semibold text-white">Sign in to play the live boards</span>
      <span className="mt-0.5 block text-[10px] text-slate-400">
        Fruit Manor and Golden Flower run live with everyone in this room.
      </span>
    </button>
  ) : boardTab === 'fruit' ? (
    <FruitManorLiveBoard
      currentUser={currentUser}
      coinBalance={coinBalance}
      isOffline={isOfflineSimulated}
      onBack={backToGames}
    />
  ) : (
    <GoldenFlowerLiveBoard
      currentUser={currentUser}
      coinBalance={coinBalance}
      isOffline={isOfflineSimulated}
      onBack={backToGames}
    />
  );

  // Same compact option strip in both chat and game mode so the controls never change shape.
  const renderOptionStrip = () => (
    <div className="mx-auto flex h-10 w-fit max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-black/55 px-1.5 shadow-[0_12px_35px_-18px_rgba(0,0,0,0.95)] backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {canPublishLocalMedia && (
        <>
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={!mediaActive ? 'Start microphone' : micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur transition-colors ${
              micInactive
                ? 'bg-rose-500/90 text-white ring-rose-300/40'
                : 'bg-white/[0.06] text-white/85 ring-white/10 hover:bg-white/[0.12]'
            }`}
          >
            {micInactive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          {isSolo && room.mode !== 'AUDIO' && (
            <>
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label={!mediaActive ? 'Start camera' : cameraOff ? 'Turn camera on' : 'Turn camera off'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 backdrop-blur transition-colors ${
                  cameraInactive
                    ? 'bg-rose-500/90 text-white ring-rose-300/40'
                    : 'bg-white/[0.06] text-white/85 ring-white/10 hover:bg-white/[0.12]'
                }`}
              >
                {cameraInactive ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
              </button>
              {mediaActive && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  aria-label="Switch camera"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/85 ring-1 ring-white/10 backdrop-blur transition-colors hover:bg-white/[0.12]"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/10" aria-hidden="true" />
        </>
      )}
      <button
        type="button"
        onClick={focusChat}
        aria-label="Live chat"
        aria-pressed={boardTab === 'chat'}
        className={`flex h-8 items-center gap-1 rounded-xl px-2.5 text-[10px] font-semibold ring-1 backdrop-blur transition-colors ${
          boardTab === 'chat'
            ? 'bg-cyan-500/20 text-cyan-100 ring-cyan-300/40'
            : 'bg-white/[0.06] text-white ring-white/10 hover:bg-white/[0.12]'
        }`}
      >
        <MessagesSquare className="w-3.5 h-3.5" />
        Chat
      </button>
      <button
        type="button"
        onClick={() => {
          toggleGiftTray();
        }}
        disabled={isOfflineSimulated || !giftsAllowed || (giftTargets.length === 0 && !isOwnerHost)}
        aria-label="Browse gifts"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95 disabled:opacity-40 ${
          showGiftTray
            ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-[#1A1206]'
            : 'bg-gradient-to-br from-pink-500 to-amber-400 text-white'
        }`}
      >
        <Gift className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setShowGamesModal(true)}
        aria-label="Mini games"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-violet-100 ring-1 transition-all active:scale-95 ${
          boardTab !== 'chat'
            ? 'bg-gradient-to-br from-violet-500 to-indigo-600 ring-violet-300/50'
            : 'bg-gradient-to-br from-violet-600 to-indigo-600 ring-transparent'
        }`}
      >
        <Gamepad2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setViewersOpen(true)}
        aria-label="Viewer list"
        title="Viewers"
        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/85 ring-1 ring-white/10 backdrop-blur transition-colors hover:bg-white/[0.12]"
      >
        <Users className="w-3.5 h-3.5" />
        {viewerProfiles.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-sky-500 text-[9px] font-bold flex items-center justify-center px-1 tabular-nums">
            {viewerProfiles.length > 99 ? '99+' : viewerProfiles.length}
          </span>
        )}
      </button>
      {canModerateSeats && (
        <button
          type="button"
          onClick={() => setViewersOpen(true)}
          aria-label="Invite viewers"
          title="Invite viewers"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-cyan-300 ring-1 ring-white/10 backdrop-blur transition-colors hover:bg-white/[0.12]"
        >
          <UserPlus className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={() => setSettingsOpen(true)}
        aria-label="Live settings"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/85 ring-1 ring-white/10 backdrop-blur transition-colors hover:bg-white/[0.12]"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // Gift / Lucky tray body — rendered as a compact floating board (same idea as the mini games board).
  const giftTrayContent = (
    <>
      <div className="flex shrink-0 items-center gap-1.5 px-2 pt-1.5 pb-1">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-amber-300 to-orange-500 text-[#1A1206]">
          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="flex h-6 w-[112px] shrink-0 items-center rounded-lg border border-white/[0.08] bg-white/[0.04] p-0.5">
          <button
            type="button"
            onClick={() => setGiftTab('all')}
            aria-pressed={giftTab !== 'lucky'}
            className={`flex h-full flex-1 items-center justify-center gap-1 rounded-md text-[9px] font-bold transition-all ${
              giftTab !== 'lucky'
                ? 'bg-white/[0.12] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Gift className="h-2.5 w-2.5" aria-hidden="true" />
            Gift
          </button>
          <button
            type="button"
            onClick={() => setGiftTab('lucky')}
            aria-pressed={giftTab === 'lucky'}
            className={`flex h-full flex-1 items-center justify-center gap-1 rounded-md text-[9px] font-black transition-all ${
              giftTab === 'lucky'
                ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 text-[#1A1206]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            Lucky
          </button>
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-amber-300 to-orange-500" />
          <span className="font-mono text-[10px] font-bold leading-none text-amber-200 tabular-nums">
            {coinBalance.toLocaleString()}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            setShowGiftTray(false);
          }}
          aria-label="Close gift tray"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.07] text-slate-300 hover:bg-white/[0.14]"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1 overflow-x-auto px-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="shrink-0 pr-0.5 text-[8px] font-bold uppercase tracking-wider text-slate-500">
          To
        </span>
        {giftTargets.length === 0 ? (
          <span className="text-[9px] text-slate-400">
            {isOwnerHost ? 'No viewers to gift yet' : 'No guests on stage yet'}
          </span>
        ) : (
          <>
            <button
              type="button"
              disabled={giftSelectionBusy}
              onClick={() =>
                setGiftTargetUids(
                  allGiftTargetsSelected ? [] : giftTargets.map((target) => target.uid)
                )
              }
              aria-pressed={allGiftTargetsSelected}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[9px] font-extrabold transition-all disabled:opacity-60 ${
                allGiftTargetsSelected
                  ? 'border-amber-300/50 bg-[linear-gradient(120deg,rgba(251,191,36,0.18),rgba(236,72,153,0.12))] text-amber-100'
                  : 'border-white/[0.09] bg-white/[0.05] text-slate-200 hover:bg-white/[0.09]'
              }`}
            >
              {allGiftTargetsSelected && <Check className="h-3 w-3" />}
              All
            </button>
            {giftTargets.map((target) => {
              const active = giftTargetUids.includes(target.uid);
              return (
                <button
                  key={target.uid}
                  type="button"
                  disabled={giftSelectionBusy}
                  onClick={() =>
                    setGiftTargetUids((current) =>
                      current.includes(target.uid)
                        ? current.filter((uid) => uid !== target.uid)
                        : [...current, target.uid]
                    )
                  }
                  aria-label={`${active ? 'Deselect' : 'Select'} ${target.name}`}
                  aria-pressed={active}
                  className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border py-0.5 pl-1 pr-1.5 transition-all disabled:opacity-60 ${
                    active
                      ? 'border-amber-300/50 bg-[linear-gradient(120deg,rgba(251,191,36,0.16),rgba(236,72,153,0.10))]'
                      : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.06]'
                  }`}
                >
                  <Avatar
                    name={target.name}
                    color={target.avatarColor}
                    avatarUrl={target.avatarUrl}
                    size="xs"
                    className="h-6! w-6! text-[8px]"
                  />
                  <span className="flex flex-col items-start leading-none">
                    <span className="max-w-[56px] truncate text-[9px] font-bold text-white">
                      {target.name}
                    </span>
                    <span className="mt-0.5 text-[6.5px] font-black tracking-wide text-sky-300">
                      {target.isHost ? 'HOST' : target.isViewer ? 'VIEWER' : `SEAT ${target.seatNumber ?? ''}`}
                    </span>
                  </span>
                  {active && <Check className="h-3 w-3 shrink-0 text-amber-300" />}
                </button>
              );
            })}
          </>
        )}
      </div>

      {giftTab === 'lucky' ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="grid max-h-[144px] grid-cols-4 gap-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {Object.values(LUCKY_GIFTS).map((box) => {
              const selected = box.giftId === luckyBoxId;
              const affordable =
                selectedGiftTargets.length > 0 &&
                box.price * luckyQty * selectedGiftTargets.length <= coinBalance;
              return (
                <button
                  key={box.giftId}
                  type="button"
                  disabled={luckyBusy}
                  onClick={() => setLuckyBoxId(box.giftId)}
                  title={`${box.name} — up to ×520 (${luckyMaxPayout(box).toLocaleString()} Coins)`}
                  aria-label={`Select ${box.name}, ${box.price} coins, up to ${luckyMaxPayout(
                    box
                  ).toLocaleString()} coins`}
                  className={`relative flex w-full flex-col items-center gap-0.5 rounded-xl border px-1 py-1 transition-all disabled:opacity-60 ${
                    selected
                      ? 'border-amber-300/60 bg-[linear-gradient(180deg,rgba(251,191,36,0.16),rgba(236,72,153,0.07))] shadow-[0_0_12px_rgba(251,191,36,0.20)]'
                      : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="absolute -right-1 -top-1 z-10 rounded-full bg-gradient-to-r from-fuchsia-500 to-pink-500 px-1 py-px text-[6.5px] font-black uppercase leading-none tracking-wide text-white shadow-[0_2px_6px_rgba(236,72,153,0.5)]">
                    Lucky
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative grid h-8 w-8 shrink-0 place-items-center rounded-2xl text-white"
                    style={
                      hasLuckyGift3DArt(box.giftId)
                        ? undefined
                        : {
                            background: `radial-gradient(circle at 32% 24%, rgba(255,255,255,0.55), transparent 44%), linear-gradient(150deg, ${box.accentHex ?? '#F59E0B'}, #0B0D16 130%)`,
                            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.55), 0 6px 14px -6px ${box.accentHex ?? '#F59E0B'}cc`,
                          }
                    }
                  >
                    {hasLuckyGift3DArt(box.giftId) ? (
                      <LuckyGift3DArt giftId={box.giftId} size={30} />
                    ) : box.imageUrl ? (
                      <img
                        src={box.imageUrl}
                        alt=''
                        draggable={false}
                        className='h-5 w-5 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]'
                      />
                    ) : (
                      <span className='text-sm text-amber-200 drop-shadow'>✦</span>
                    )}
                  </span>
                  <p className="w-full truncate text-center text-[8.5px] font-bold leading-tight text-white">
                    {box.name}
                  </p>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/10 px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none tabular-nums text-amber-200">
                    <span className="h-0.5 w-0.5 rounded-full bg-gradient-to-br from-amber-300 to-yellow-600" />
                    {box.price.toLocaleString()}
                  </span>
                </button>
              );
            })}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 border-t border-white/[0.08] px-2 py-1.5">
            <div className="flex h-7 shrink-0 items-center rounded-lg border border-white/[0.08] bg-white/[0.04] p-0.5">
              {([1, 5, 10] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={luckyBusy}
                  onClick={() => setLuckyQty(q)}
                  className={`h-full rounded-md px-2 font-mono text-[10px] font-bold tabular-nums transition-colors ${
                    luckyQty === q
                      ? 'bg-amber-400/90 text-[#1A1206]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  ×{q}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={
                !currentUser ||
                giftSelectionBusy ||
                isOfflineSimulated ||
                !giftsAllowed ||
                selectedGiftTargets.length === 0 ||
                coinBalance < luckyTotalCost
              }
              onClick={() => void openLucky()}
              title={
                selectedGiftTargets.length > 0
                  ? `Send ${luckyQty} Lucky gift${luckyQty === 1 ? '' : 's'} to each of ${
                      selectedGiftTargets.length
                    } selected guest${selectedGiftTargets.length === 1 ? '' : 's'}`
                  : 'Select at least one guest'
              }
              className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 text-[10px] font-extrabold text-[#1A1206] shadow-[0_3px_12px_rgba(249,115,22,0.35)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {luckyBusy
                ? 'Opening…'
                : `Open ×${luckyQty} · ${luckyTotalCost.toLocaleString()}`}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto px-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(['all', 'classic', 'premium', 'luxury'] as const).map((key) => {
              const active = giftTab === key;
              const label = key === 'all' ? 'All' : key[0].toUpperCase() + key.slice(1);
              const count =
                key === 'all' ? gifts.length : gifts.filter((g) => giftTier(g.price) === key).length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGiftTab(key)}
                  aria-label={`Show ${label} gifts`}
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[8px] font-bold leading-none transition-all ${
                    active
                      ? 'border-amber-300/45 bg-[linear-gradient(120deg,rgba(251,191,36,0.20),rgba(236,72,153,0.14))] text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  {label}
                  <span className={`ml-1 font-mono text-[7px] tabular-nums ${active ? 'text-amber-200' : 'opacity-50'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="grid max-h-[144px] grid-cols-5 gap-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {visibleGifts.map((gift) => {
              const selected = gift.giftId === selectedGiftId;
              const affordable =
                selectedGiftTargets.length > 0 && gift.price * selectedGiftTargets.length <= coinBalance;
              const luxury = giftTier(gift.price) === 'luxury';
              return (
                <button
                  key={gift.giftId}
                  type="button"
                  disabled={isOfflineSimulated}
                  onClick={() => setSelectedGiftId(gift.giftId)}
                  aria-label={`Select ${gift.name}, ${gift.price} coins`}
                  title={gift.name}
                  className={`relative flex w-full flex-col items-center gap-1 rounded-2xl border px-1 py-2 transition-all duration-150 disabled:opacity-45 ${
                    selected
                      ? 'scale-[1.02]'
                      : 'border-white/[0.07] bg-[linear-gradient(160deg,rgba(255,255,255,0.07),rgba(255,255,255,0.015))] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_6px_14px_-8px_rgba(0,0,0,0.9)] hover:-translate-y-0.5 hover:border-white/20 hover:bg-[linear-gradient(160deg,rgba(255,255,255,0.10),rgba(255,255,255,0.02))]'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: `${gift.accentHex}99`,
                          background: `linear-gradient(180deg, ${gift.accentHex}26, rgba(255,255,255,0.03))`,
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.18), 0 0 0 1px ${gift.accentHex}55, 0 8px 20px ${gift.accentHex}33`,
                        }
                      : undefined
                  }
                >
                  {luxury && (
                    <span className="absolute right-0.5 top-0.5 rounded-sm bg-gradient-to-r from-amber-400 to-pink-500 px-0.5 text-[5px] font-black leading-[8px] tracking-wider text-[#1A1206]">
                      LUX
                    </span>
                  )}
                  <GiftArtwork
                    src={gift.imageUrl}
                    alt={gift.name}
                    size={36}
                    className={`drop-shadow-[0_6px_8px_rgba(0,0,0,0.55)] ${affordable ? '' : 'opacity-40 saturate-50'}`}
                  />
                  <p className="w-full truncate text-center text-[8.5px] font-bold leading-tight text-white">
                    {gift.name}
                  </p>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none tabular-nums ${
                      affordable ? 'bg-amber-400/10 text-amber-200' : 'bg-rose-500/10 text-rose-300/80'
                    }`}
                  >
                    <span className="h-0.5 w-0.5 rounded-full bg-gradient-to-br from-amber-300 to-yellow-600" />
                    {gift.price.toLocaleString()}
                  </span>
                </button>
              );
            })}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 border-t border-white/[0.08] px-2 py-1.5">
            {selectedGift ? (
              <>
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
                  style={{
                    borderColor: `${selectedGift.accentHex}66`,
                    background: `radial-gradient(circle at 50% 40%, ${selectedGift.accentHex}33, rgba(10,13,22,0.7))`,
                  }}
                >
                  <GiftArtwork src={selectedGift.imageUrl} alt={selectedGift.name} size={28} />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-[10px] font-bold text-white">{selectedGift.name}</p>
                  <p className="truncate text-[8px] text-slate-400">
                    {selectedGiftTargets.length === 1
                      ? `to ${selectedGiftTargets[0].name}${
                          selectedGiftTargets[0].isHost
                            ? ' · Host'
                            : selectedGiftTargets[0].seatNumber
                              ? ` · Seat ${selectedGiftTargets[0].seatNumber}`
                              : ''
                        }`
                      : selectedGiftTargets.length > 1
                        ? `${selectedGiftTargets.length} guests selected`
                        : 'Pick a recipient'}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono text-[9px] tabular-nums ${
                    coinBalance < selectedGiftTotal ? 'text-rose-300' : 'text-amber-300'
                  }`}
                >
                  {selectedGiftTotal.toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={
                    !currentUser ||
                    giftSelectionBusy ||
                    isOfflineSimulated ||
                    !giftsAllowed ||
                    selectedGiftTargets.length === 0 ||
                    coinBalance < selectedGiftTotal
                  }
                  onClick={() => void sendSelectedGifts()}
                  className="relative inline-flex h-8 shrink-0 items-center gap-1 overflow-hidden rounded-lg bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 px-3 text-[10px] font-extrabold text-[#1A1206] shadow-[0_3px_12px_rgba(249,115,22,0.35)] transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-3 w-3" aria-hidden="true" />
                  {giftBusy ? 'Sending…' : 'Send'}
                  <span
                    className="gfx-shine-loop pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.35) 50%, transparent 60%)',
                    }}
                  />
                </button>
              </>
            ) : (
              <p className="py-1 text-[10px] text-slate-400">Pick a gift to send.</p>
            )}
          </div>
        </>
      )}
    </>
  );

  return (
    <div
      className={`theme-dark-stage fixed inset-0 bg-[#07080D] text-white overflow-hidden ${isSolo ? '' : 'flex flex-col'}`}
      style={
        liveViewport
          ? { height: `${liveViewport.height}px`, top: `${liveViewport.offsetTop}px` }
          : undefined
      }
    >
      {audioBlockedCount > 0 && (
        <button
          type="button"
          onClick={retryPendingAudio}
          className="fixed left-1/2 top-[calc(var(--safe-top)+4.25rem)] z-[70] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-[#241804] shadow-[0_14px_34px_-14px_rgba(245,185,63,0.95)] ring-1 ring-amber-100/70"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          Tap to enable audio
        </button>
      )}
      {/* Stage background: solo = full-screen host feed; multi-guest = ambient gradient (host lives in Seat 1) */}
      {/* Layer 0 — background only, never intercepts taps or scrolls with the seats */}
      <div className="pointer-events-none absolute inset-0 z-0">
        {isSolo ? (
          <>
            {remoteStream && (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={remoteMuted}
                className={
                  room.mode === 'AUDIO'
                    ? 'pointer-events-none absolute h-px w-px opacity-0'
                    : 'absolute inset-0 w-full h-full object-cover'
                }
              />
            )}
            {showLocalVideo ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 w-full h-full object-cover ${
                  cameraFacing === 'Front' && mediaPrefs.mirror ? '-scale-x-100' : ''
                }`}
              />
            ) : showCoverImage ? (
              <MediaImage
                src={room.thumbnailUrl}
                alt={room.title}
                fallbackGradient={room.fallbackGradient}
                fallbackTitle={room.title}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : !showVideoFeed ? (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ background: room.fallbackGradient }}
              >
                <div className="flex flex-col items-center gap-4 text-center px-6 -mt-24">
                  <div className="relative">
                    {hostSpeaking && (
                      <>
                        <span className="absolute inset-0 rounded-full bg-fuchsia-500/25" />
                        <span className="absolute -inset-3 rounded-full border border-fuchsia-400/40 animate-pulse" />
                      </>
                    )}
                    <Avatar
                      name={host.displayName}
                      color={host.avatarColor}
                      size="xl"
                      isSpeaking={hostSpeaking}
                      className="relative ring-4 ring-white/20"
                    />
                  </div>
                  <div>
                    <p className="font-display text-lg font-semibold text-white">
                      {room.mode === 'AUDIO' ? host.displayName : 'Camera Paused'}
                    </p>
                    <p className="text-xs text-slate-300 mt-1">
                      {room.mode === 'AUDIO'
                        ? `Audio Live · ${occupiedCount} guests on stage`
                        : `Hosted by ${host.displayName}`}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="absolute inset-0 overflow-hidden">
            <RoyalNeonLoungeShell seatCount={guestSeats.length} backdropOnly />
          </div>
        )}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
      </div>

      {/* Media start loading overlay (host) */}
      {isSolo && isOwnerHost && mediaStarting && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-black/60 px-6 py-5 backdrop-blur-md border border-white/10">
            <Loader2 className="w-7 h-7 animate-spin text-cyan-300" />
            <p className="text-xs font-semibold text-white">Starting camera &amp; microphone…</p>
          </div>
        </div>
      )}

      {/* Multi-guest stage: host in Seat 1 + guest seats in an adaptive tile grid */}
      {/* Fixed size — nothing that opens below may resize or cover the seats. */}
      {!isSolo && (
        <div
          ref={stageRef}
          className={`relative z-10 order-2 flex-1 min-h-0 overflow-hidden px-3 sm:px-5 ${royalLayout.capacity >= 15 ? 'pt-2 pb-2' : 'pt-2 pb-3 sm:pb-4'}`}
        >
          {(
          <div
            className={`relative z-10 grid w-full items-start gap-x-2 ${royalLayout.capacity >= 15 ? 'gap-y-2' : 'gap-y-3'}`}
            style={{
              gridTemplateColumns: `repeat(${stageCols}, minmax(0, 1fr))`,
              // Fixed row height (seat + 30px label stack). Rows never resize,
              // so no seat can ever shift up or down.
              gridAutoRows: `${stageSeatCirclePx + 30}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'top center',
            }}
          >
            {/* Seat 1 — Host (inside the same unified grid) */}
            <div
              className="relative flex min-h-0 min-w-0 flex-col items-center justify-start gap-0.5 pt-0.5"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('button')) return;
                openGiftForUid(host.uid);
              }}
            >
              <div className="order-2 relative z-20 w-full min-w-0 text-center leading-none">
                <span className="inline-block max-w-full truncate align-middle">
                  <SeatNameRow name={host.displayName} compact={compactStage} />
                </span>
              </div>
              <div
                className={`group relative order-1 shrink-0 rounded-full p-px transition-colors duration-300 ${
                  hostSpeaking
                    ? 'bg-gradient-to-br from-amber-200/90 via-yellow-400/40 to-amber-600/60 shadow-[0_0_0_1px_rgba(251,191,36,0.30),0_30px_70px_-28px_rgba(251,191,36,0.60)]'
                    : 'bg-gradient-to-br from-amber-200/35 via-white/[0.07] to-amber-500/25 shadow-[0_30px_70px_-36px_rgba(0,0,0,0.95)]'
                }`}
                style={{ width: stageSeatCirclePx, height: stageSeatCirclePx }}
              >
                <div className={`relative h-full w-full rounded-full bg-[#0B0D16] ${hostSeatShowsVideo ? 'overflow-hidden' : 'overflow-visible'}`}>
                  <span className="pointer-events-none absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  {isSolo && isOwnerHost && mediaActive && !cameraOff && room.mode !== 'AUDIO' ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`absolute inset-0 w-full h-full object-cover ${
                        cameraFacing === 'Front' && mediaPrefs.mirror ? '-scale-x-100' : ''
                      }`}
                    />
                  ) : isSolo && remoteStream && room.mode !== 'AUDIO' ? (
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      muted={remoteMuted}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      {remoteStream && (
                        <video
                          ref={remoteVideoRef}
                          autoPlay
                          playsInline
                          muted={remoteMuted}
                          className="pointer-events-none absolute h-px w-px opacity-0"
                        />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center">
                        <SeatAvatar
                          name={host.displayName}
                          color={host.avatarColor}
                          avatarUrl={host.avatarUrl}
                          sizePx={Math.max(20, stageSeatCirclePx - 2)}
                          speaking={hostSpeaking}
                          frameId={host.frameId}
                          showCrown
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="order-3 relative z-20 flex h-3 items-center justify-center">
                <SeatGiftCounter diamonds={giftEarnings.get(host.uid) ?? 0} compact={compactStage} />
              </div>
            </div>

            {/* Guest seats — normalized array, Host excluded, unique numbers */}
            {guestSeats.map((seat) => {
              const isOccupied = seat.status === 'OCCUPIED';
              const isLocked = seat.status === 'LOCKED' || seat.isLocked === true;
              const isRequested = seat.status === 'REQUESTED';
              const canControlSeat = canModerateSeats && !isRequested;
              const isMySeat = Boolean(
                currentUser && isOccupied && seat.occupantUid === currentUser.uid
              );
              const seatOccupant = seat.occupantUid
                ? users.find((u) => u.uid === seat.occupantUid)
                : undefined;
              const seatVideoStream =
                isMySeat && mediaActive && mediaHandleRef.current
                  ? mediaHandleRef.current.stream
                  : seat.occupantUid
                    ? guestStreams[seat.occupantUid]
                    : undefined;
              const seatHasVideo =
                isSolo &&
                Boolean(seatVideoStream && seatVideoStream.getVideoTracks().length > 0);
              const tinySeat = stageTiny;
              const avatarPx = Math.max(20, stageSeatCirclePx - 2);
              const armchairPx = Math.max(20, Math.round(stageSeatCirclePx * 0.62));
              // Empty seat: only the 3D warm tan armchair (the corner badge
              // already carries the seat number) - no centered "+" overlay.
              const emptySeatArmchair = (
                <span
                  className="relative flex items-center justify-center"
                  style={{ width: armchairPx, height: armchairPx }}
                >
                  <ArmchairIcon className="h-full w-full drop-shadow-[0_3px_7px_rgba(0,0,0,0.5)]" />
                </span>
              );

              return (
                <div
                  key={seat.seatNumber}
                  className="relative min-h-0 min-w-0"
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button')) return;
                    if (canControlSeat) return; // host tap = moderation controls
                    if (!isOccupied || !seat.occupantUid || isMySeat) return;
                    // Tap an occupied seat → open that guest's profile mini-page
                    const profile = users.find((u) => u.uid === seat.occupantUid);
                    if (profile) onOpenProfile(profile);
                  }}
                >
                  <div className="flex h-full min-w-0 flex-col items-center justify-start gap-0.5 pt-0.5">
                    <div className="order-2 relative z-20 w-full min-w-0 text-center leading-none">
                      {isOccupied && (
                        <span className="inline-block max-w-full truncate align-middle">
                          <SeatNameRow
                            name={seat.occupantName ?? 'Guest'}
                            compact={compactStage || tinySeat}
                          />
                        </span>
                      )}
                    </div>
                    <div
                      className={`group relative order-1 shrink-0 rounded-full backdrop-blur-md transition-colors duration-300 ${
                        isOccupied && seatHasVideo ? 'overflow-hidden' : 'overflow-visible'
                      } ${
                        isOccupied
                          ? seatHasVideo
                            ? seat.isSpeaking && !seat.isMuted
                              ? 'border border-amber-300/70 bg-gradient-to-b from-amber-400/[0.20] to-black/[0.15] shadow-[0_0_0_1px_rgba(251,191,36,0.35),0_18px_40px_-20px_rgba(251,191,36,0.65)]'
                              : 'border border-amber-200/20 bg-gradient-to-b from-amber-300/[0.10] to-black/[0.12]'
                            : 'border border-transparent bg-transparent shadow-none'
                          : isLocked
                            ? compactStage
                              ? 'border border-amber-200/15 bg-amber-100/[0.03] opacity-90'
                              : 'border border-amber-200/10 bg-amber-100/[0.02] opacity-60'
                            : isRequested
                              ? 'border border-amber-300/45 bg-gradient-to-b from-amber-400/[0.14] to-black/[0.10]'
                              : 'border border-amber-300/45 bg-gradient-to-b from-amber-200/[0.10] via-purple-950/35 to-[#160b2a]/60 shadow-[0_0_16px_rgba(251,191,36,0.18),inset_0_0_14px_rgba(255,255,255,0.06)] hover:border-amber-200/60 hover:from-amber-300/[0.16] hover:shadow-[0_18px_38px_-24px_rgba(251,191,36,0.55)]'
                      } ${canControlSeat || isMySeat ? 'cursor-pointer' : ''}`}
                      style={{ width: stageSeatCirclePx, height: stageSeatCirclePx }}
                      role={canControlSeat || isMySeat ? 'button' : undefined}
                      tabIndex={canControlSeat || isMySeat ? 0 : undefined}
                      aria-label={
                        canControlSeat
                          ? `Seat ${seat.seatNumber}. ${
                              isOccupied
                                ? `Occupied by ${seat.occupantName ?? 'guest'}.`
                                : isLocked
                                  ? 'Locked.'
                                  : 'Available.'
                            } Click to open seat options.`
                          : undefined
                      }
                      onClick={
                        canControlSeat || isMySeat
                          ? () => setActionSheetSeat(seat)
                          : undefined
                      }
                      onKeyDown={
                        canControlSeat || isMySeat
                          ? (event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key !== 'Enter' && event.key !== ' ') return;
                              event.preventDefault();
                              setActionSheetSeat(seat);
                            }
                          : undefined
                      }
                    >
                      {!(isOccupied && !seatHasVideo) && (
                        <span className="pointer-events-none absolute inset-x-5 top-0 z-10 h-px bg-gradient-to-r from-transparent via-amber-200/25 to-transparent" />
                      )}
                      {!isOccupied && <SeatNumberPlaque n={seat.seatNumber} />}
                      {isOccupied ? (
                        <>
                          {seatVideoStream ? (
                            <GuestTileMedia
                              stream={seatVideoStream}
                              muted={isMySeat || remoteMuted || Boolean(seat.isMuted)}
                              name={seat.occupantName ?? 'Guest'}
                              color={seat.occupantAvatarColor}
                              speaking={seat.isSpeaking && !seat.isMuted}
                              audioOnly={!isSolo}
                            />
                          ) : null}
                          {seatHasVideo ? null : (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <SeatAvatar
                                name={seat.occupantName ?? 'Guest'}
                                color={seat.occupantAvatarColor}
                                avatarUrl={seatOccupant?.avatarUrl}
                                sizePx={avatarPx}
                                speaking={seat.isSpeaking && !seat.isMuted}
                                frameId={seat.occupantFrameId}
                              />
                            </div>
                          )}
                          {seat.isMuted && (
                            <span className="absolute right-1 top-1 z-10 grid h-4 w-4 place-items-center rounded-full bg-black/60 ring-1 ring-rose-300/40">
                              <MicOff className="h-2 w-2 text-rose-300" />
                            </span>
                          )}
                        </>
                      ) : isRequested ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span
                            className={`relative flex animate-pulse items-center justify-center rounded-full p-px ${seatBadgeTone.sky.glow} ${
                              compactStage ? 'h-8 w-8' : 'h-11 w-11'
                            }`}
                          >
                            <span
                              className={`absolute inset-0 rounded-full bg-gradient-to-br ${seatBadgeTone.sky.ring}`}
                            />
                            <span className="relative flex h-full w-full items-center justify-center rounded-full bg-[#0E0C1B]/90 ring-1 ring-white/10">
                              <UserCheck
                                className={`${seatBadgeTone.sky.icon} ${compactStage ? 'w-3 h-3' : 'w-4 h-4'}`}
                              />
                            </span>
                          </span>
                        </div>
                      ) : canControlSeat ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                          {isLocked ? (
                            <span className="flex h-full w-full items-center justify-center rounded-full border border-slate-300/25 bg-slate-500/10 text-lg">
                              🔒
                            </span>
                          ) : (
                            emptySeatArmchair
                          )}
                        </div>
                      ) : allowGuestRequests && !mySeat ? (
                        <button
                          type="button"
                          disabled={isOfflineSimulated}
                          onClick={(event) => {
                            event.stopPropagation();
                            onRequestSeat(room.roomId, seat.seatNumber);
                          }}
                          aria-label={`Request seat ${seat.seatNumber}, host approval required`}
                          title="Request seat — the host approves guests"
                          className="absolute inset-0 h-full w-full transition-all active:scale-[0.98] disabled:opacity-40"
                        >
                          <span className="absolute inset-0 flex items-center justify-center">
                            {emptySeatArmchair}
                          </span>
                        </button>
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          {emptySeatArmchair}
                        </div>
                      )}

                    </div>
                    {isOccupied ? (
                      <div className="order-3 relative z-20 flex h-3 items-center justify-center">
                        <SeatGiftCounter
                          diamonds={seat.occupantUid ? giftEarnings.get(seat.occupantUid) ?? 0 : 0}
                          compact={compactStage || tinySeat}
                        />
                      </div>
                    ) : !compactStage && !tinySeat ? (
                      <div className="order-3 flex h-3 items-center justify-center">
                        <span className="whitespace-nowrap text-[9px] font-semibold leading-none text-amber-200/90">
                          {isLocked
                            ? 'Locked'
                            : canControlSeat
                              ? 'Invite'
                              : isRequested
                                ? 'Requested'
                                : allowGuestRequests && !mySeat
                                  ? 'Join'
                                  : 'Open'}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* Top overlay bar */}
      <div className={`${isSolo ? 'absolute top-0 inset-x-0' : 'relative order-1 shrink-0'} z-30 px-3 sm:px-4 ${
        isSolo
          ? 'pt-[calc(var(--safe-top)+0.75rem)]'
          : 'pt-[calc(var(--safe-top)+0.5rem)]'
      } flex items-center justify-between gap-1.5 sm:gap-2`}>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenProfile(host)}
            className={`flex min-w-0 items-center gap-2 py-1 pl-1 pr-3 backdrop-blur-xl ${
              isSolo
                ? 'rounded-full border-2 border-cyan-400/70 bg-black/55'
                : 'rounded-2xl bg-white/[0.06] ring-1 ring-white/10 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.9)]'
            }`}
          >
            <Avatar
              name={host.displayName}
              color={host.avatarColor}
              avatarUrl={host.avatarUrl}
              size="xs"
              isLiveRing={streamIsLive}
            />
            <span className="min-w-0 text-left">
              <span className="block text-xs font-bold text-white truncate max-w-[84px] sm:max-w-[130px]">
                {host.displayName}
              </span>
              <span className="block text-[10px] font-medium text-slate-300 truncate max-w-[84px] sm:max-w-[130px]">
                @{host.username}
                {isOwnerHost ? ' · You' : ''}
              </span>
            </span>
          </button>
          {!isOwnerHost && (
            <button
              type="button"
              onClick={() => onToggleFollow(host.uid)}
              className={`hidden min-[400px]:inline-flex shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                isFollowingHost
                  ? 'bg-white/10 text-slate-200 ring-1 ring-white/15'
                  : 'bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white shadow-lg shadow-violet-950/40'
              }`}
            >
              {isFollowingHost ? 'Following' : '+ Follow'}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setViewersOpen(true)}
            title="View connected viewers"
            aria-label={`Viewer list, ${room.viewerCount.toLocaleString()} watching`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/[0.05] px-2 py-1.5 text-[10px] font-semibold tabular-nums text-white/85 ring-1 ring-white/10 backdrop-blur-xl transition-colors hover:bg-white/[0.1] sm:px-2.5 sm:text-[11px]"
          >
            <Eye className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
            <span>{room.viewerCount.toLocaleString()}</span>
          </button>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/[0.05] px-2 py-1.5 text-[10px] font-semibold tabular-nums text-white/85 ring-1 ring-white/10 backdrop-blur-xl sm:px-2.5 sm:text-[11px]">
            <Radio className="w-3.5 h-3.5 text-fuchsia-400" aria-hidden="true" />
            <span>{formatDuration(room.durationSeconds)}</span>
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[9px] font-bold tracking-wider sm:px-2.5 sm:text-[10px] ${statusBadge.className}`}
          >
            {streamIsLive && (
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
            )}
            <span className="max-[380px]:hidden">{statusBadge.label}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              if (isOwnerHost) {
                setConfirmEndOpen(true);
                return;
              }
              stopLocalMedia();
              onLeaveRoom();
            }}
            aria-label={isOwnerHost ? 'End live room' : 'Leave live room'}
            title={isOwnerHost ? 'End live' : 'Leave room'}
            className={`rounded-full flex items-center justify-center transition-colors ${
              isSolo
                ? 'w-10 h-10 bg-black/70 hover:bg-black/90 border border-white/10'
                : 'z-30 w-10 h-10 border border-rose-200/45 bg-rose-600/85 text-white shadow-[0_0_18px_rgba(225,29,72,0.55)] backdrop-blur-md hover:bg-rose-500'
            }`}
          >
            <X className={isSolo ? 'w-5 h-5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>

      {/* Room title + category */}
      <div
        className={`${
          isSolo
            ? 'absolute top-[calc(var(--safe-top)+3.5rem)] inset-x-0 pb-1'
            : 'relative order-1 shrink-0 mt-1.5 mb-3 min-h-[18px]'
        } z-30 px-3 sm:px-4 flex items-center gap-1.5 min-w-0`}
      >
        <p className="min-w-0 truncate text-[11.5px] font-medium text-white/75 sm:text-[12.5px]">
          {room.title}
        </p>
        <span className="shrink-0 rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-semibold text-slate-300 ring-1 ring-white/[0.08]">
          {room.category}
        </span>
        {room.isPrivateFollowersOnly && (
          <span className="shrink-0 rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-100 ring-1 ring-violet-300/30">
            Followers only
          </span>
        )}
        {room.mode === 'MULTI_GUEST' && (
          <span className="shrink-0 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 ring-1 ring-cyan-300/30">
            {room.seatCount ?? seats.length} seats
          </span>
        )}
      </div>

      {/* Sound is always on in multi-guest rooms (no sound toggle button). */}
      {receivesHost && !remoteStream && room.status === 'LIVE' && !isOfflineSimulated && !hostStreamWaitExpired && (
        <div className="absolute top-16 inset-x-0 z-20 flex justify-center px-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 py-1.5 text-[11px] text-slate-200 ring-1 ring-white/10 backdrop-blur-xl">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            {broadcastState === 'ended' ? 'Stream ended' : 'Connecting to live…'}
          </span>
        </div>
      )}

      {rtcMode === 'agora' && broadcastState === 'ended' && room.status === 'LIVE' && (
        <div className="absolute top-16 inset-x-0 z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={() => setReconnectTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1.5 text-[11px] font-bold text-[#241804] shadow-[0_10px_26px_-12px_rgba(245,185,63,0.95)] ring-1 ring-amber-100/70"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            Audio disconnected · Tap to reconnect
          </button>
        </div>
      )}

      {/* Gift effects overlay (particles + banners + cinematic gifts) */}
      <GiftEffectsOverlay fx={giftFx} onExpire={handleGiftFxExpire} />

      {/* Lucky results: compact floating banner, never blocks the room */}
      {luckyNotice && <LuckyWinBanner notice={luckyNotice} />}

      {/* Recipient feedback: exact Diamonds earned */}
      {receivedNotice && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center px-4">
          <div className="gfx-sheet rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-500/25 via-sky-500/20 to-fuchsia-500/25 px-4 py-2 text-center shadow-[0_8px_30px_-12px_rgba(34,211,238,0.8)] backdrop-blur-md">
            <p className="text-sm font-extrabold text-white">
              💎 {receivedNotice}
            </p>
            <p className="text-[10px] font-medium text-cyan-100/80">gift received</p>
          </div>
        </div>
      )}

      {/* Floating like hearts (local taps + real-time room likes) */}
      {floatingLikes.length > 0 && (
        <div className="pointer-events-none absolute right-10 bottom-44 z-30 flex flex-col items-center">
          {floatingLikes.map((heart) => (
            <Heart
              key={heart.id}
              className="live-like-heart absolute w-6 h-6 fill-pink-500 text-pink-400 drop-shadow-[0_2px_8px_rgba(236,72,153,0.6)]"
              style={
                {
                  marginLeft: heart.offset,
                  '--like-rotate': `${heart.rotate}deg`,
                } as React.CSSProperties
              }
              aria-hidden="true"
            />
          ))}
        </div>
      )}

      {/* Bottom stack: chat, controls, input — content anchors to the bottom so
          controls never drift down when the chat input opens (it overlays). */}
      <div className={`${isSolo ? 'absolute inset-x-0 bottom-0' : `relative order-3 ${keyboardOpen ? 'h-auto' : 'h-[220px]'} min-h-0 shrink`} z-0 flex min-h-0 flex-col justify-end gap-2 bg-[linear-gradient(180deg,rgba(36,13,68,0.10)_0%,rgba(20,8,43,0.35)_45%,rgba(9,5,20,0.60)_100%)] px-3 pb-[calc(var(--safe-bottom)+0.75rem)] backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,black_22%)] sm:px-4`}>
        {/* Live game board header (solo rooms; multi-guest shows the seat strip instead) */}
        {boardTab !== 'chat' && isSolo && (
          <div className="mx-auto flex w-full max-w-md items-center justify-between pb-1">
            <span className="text-[11px] font-bold text-violet-300 flex items-center gap-1.5">
              <Gamepad2 className="w-3.5 h-3.5" />
              {boardTab === 'fruit' ? 'Fruit Manor Live' : 'Golden Flower Live'}
            </span>
            <button
              type="button"
              onClick={() => setBoardTab('chat')}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white flex items-center gap-1 transition-colors"
            >
              <MessagesSquare className="w-3 h-3" />
              <span>Back to Chat</span>
            </button>
          </div>
        )}

        {!isSolo && showGiftTray ? null : boardTab === 'chat' && !showGiftTray ? (
        isSolo ? (
          <div
            ref={chatScrollRef}
            className="max-h-60 max-w-[85%] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-w-md"
          >
            <div className="space-y-1.5">
            {visibleComments.map((comment) => {
                const isOwnMessage = Boolean(
                  currentUser && comment.uid === currentUser.uid
                );
                const canDeleteMessage =
                  !comment.isGiftEvent && (canModerate || isOwnMessage);
                const canFlagUser =
                  !comment.isGiftEvent && Boolean(currentUser) && !isOwnMessage;
                const menuOpen = messageMenuId === comment.id;
                return (
                  <div key={comment.id} className="flex flex-col items-start gap-1">
                    <div
                      className={`block w-fit max-w-full rounded-2xl backdrop-blur-sm ${
                        comment.isGiftEvent
                          ? 'bg-amber-950/30 px-3 py-2 ring-1 ring-amber-300/20'
                          : 'bg-black/55 px-4 py-2.5'
                      }`}
                    >
                      {comment.isGiftEvent && comment.giftId ? (
                        <>
                          <span className="mr-2 text-xs font-bold text-amber-200">
                            {comment.displayName}
                          </span>
                          {hasLuckyGift3DArt(comment.giftId) ? (
                            <LuckyGift3DArt giftId={comment.giftId} size={22} className="mr-1.5 align-middle" />
                          ) : (
                            (GIFT_BY_ID.get(comment.giftId) ??
                              LUCKY_BY_ID[comment.giftId]) && (
                              <GiftArtwork
                                src={
                                  (GIFT_BY_ID.get(comment.giftId) ??
                                    LUCKY_BY_ID[comment.giftId])!.imageUrl
                                }
                                size={22}
                                className="mr-1.5 inline-block align-middle"
                              />
                            )
                          )}
                          <span className="text-xs leading-relaxed text-white/90">
                            {comment.text}
                          </span>
                          <span className="ml-2 align-middle text-[10px] tabular-nums text-white/45">
                            {comment.timestampLabel}
                          </span>
                        </>
                      ) : (
                        <>
                          <RoomChatMessage comment={comment} onOpenUserProfile={openProfileFromComment} />
                          <span className="ml-2 align-middle text-[10px] tabular-nums text-white/45">
                            {comment.timestampLabel}
                          </span>
                          {(canDeleteMessage || canFlagUser) && (
                            <button
                              type="button"
                              onClick={() => setMessageMenuId(menuOpen ? null : comment.id)}
                              aria-label={`Actions for message from ${comment.displayName}`}
                              aria-expanded={menuOpen}
                              className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full align-middle text-white/45 hover:text-white hover:bg-white/10 transition-colors"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    {menuOpen && (
                      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-black/70 backdrop-blur-md border border-white/10 px-1.5 py-1">
                        {canDeleteMessage && (
                          <button
                            type="button"
                            onClick={() => {
                              setMessageMenuId(null);
                              onDeleteComment(room.roomId, comment);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                        {canFlagUser && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setMessageMenuId(null);
                                onReportUser(comment.uid);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
                            >
                              <Flag className="w-3 h-3" />
                              Report user
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMessageMenuId(null);
                                onToggleBlock(comment.uid);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
                            >
                              <Ban className="w-3 h-3" />
                              Block user
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            ref={chatScrollRef}
            className={`min-h-0 w-auto flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_15%)] ${keyboardOpen ? 'hidden' : ''}`}
          >
              <div className="flex min-h-full flex-col justify-end gap-1.5">
                {visibleComments.map((comment) => {
                    if (comment.isGiftEvent) {
                      return (
                        <div
                          key={comment.id}
                          className="inline-flex w-fit max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 rounded-[10px] bg-amber-950/25 px-2 py-1 ring-1 ring-amber-300/15 backdrop-blur-sm"
                        >
                          {comment.giftId &&
                            (hasLuckyGift3DArt(comment.giftId) ? (
                              <LuckyGift3DArt giftId={comment.giftId} size={16} className="shrink-0" />
                            ) : (
                              (GIFT_BY_ID.get(comment.giftId) ??
                                LUCKY_BY_ID[comment.giftId]) && (
                                <GiftArtwork
                                  src={
                                    (GIFT_BY_ID.get(comment.giftId) ??
                                      LUCKY_BY_ID[comment.giftId])!.imageUrl
                                  }
                                  size={16}
                                  className="shrink-0"
                                />
                              )
                            ))}
                          <span
                            className="shrink-0 text-[10.5px] font-bold text-amber-200"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}
                          >
                            {comment.displayName}
                          </span>
                          <span
                            className="min-w-0 break-words text-[10.5px] text-white/90"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}
                          >
                            {comment.text}
                          </span>
                        </div>
                      );
                    }
                    return <RoomChatMessage key={comment.id} comment={comment} onOpenUserProfile={openProfileFromComment} />;
                })}
              </div>
          </div>
        )
        ) : null}

        {/* Gift / Lucky tray (solo rooms; compact in-flow panel) */}
        {isSolo && showGiftTray && (
          <div className="gfx-sheet mx-auto flex max-h-[300px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0D16]/95 shadow-2xl backdrop-blur-2xl">
            {giftTrayContent}
          </div>
        )}

        {/* Publisher media status indicator intentionally removed. */}

        {/* Bottom input + live toolbar (chat mode; game mode uses the compact row below) */}
        {(isSolo || (boardTab === 'chat' && !showGiftTray)) && (
        <form onSubmit={handleSubmitChat} className="flex shrink-0 flex-col gap-2">
          {!showGiftTray && boardTab === 'chat' && (isSolo || chatInputOpen) && (
          <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onFocus={() => {
                  setChatInputFocused(true);
                  // The root already follows visualViewport, so the action bar
                  // stays above the keyboard. Also bring the input itself into
                  // view in case the chat list scrolled it off-screen.
                  window.setTimeout(() => {
                    chatInputRef.current?.scrollIntoView({ block: 'nearest' });
                  }, 120);
                }}
                onBlur={() => {
                  // Small delay so tapping Send/emoji does not close the bar
                  // before the click lands.
                  window.setTimeout(() => setChatInputFocused(false), 180);
                }}
                disabled={isOfflineSimulated || !canComment}
                maxLength={400}
                placeholder={
                  !currentUser
                    ? 'Sign in to chat...'
                    : isOfflineSimulated
                    ? 'Reconnect to chat...'
                    : !allowViewerComments
                    ? 'Chat is turned off by the host'
                    : isSolo
                    ? 'Comment'
                    : "What's up..."
                }
                className={`h-10 w-full rounded-xl border pl-3.5 pr-11 text-[13px] text-white backdrop-blur-xl placeholder:text-slate-400 focus:outline-none ${
                  isSolo
                    ? 'bg-[#15163A]/80 border-white/10 focus:border-cyan-400/60'
                    : 'border-white/[0.08] bg-white/[0.05] focus:border-fuchsia-400/40 focus:ring-2 focus:ring-fuchsia-500/15'
                }`}
              />
              <button
                type="button"
                onClick={() => setEmojiOpen((open) => !open)}
                aria-label="Insert emoji"
                title="Emoji"
                aria-expanded={emojiOpen}
                className={`absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                  emojiOpen
                    ? 'bg-fuchsia-500/30 text-fuchsia-200'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>
            </div>
            <button
              type="submit"
              disabled={
                (currentUser !== null && !chatInput.trim()) ||
                isOfflineSimulated ||
                !canComment ||
                sendingChat
              }
              aria-label="Send comment"
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-600 hover:from-fuchsia-400 hover:to-violet-500 disabled:opacity-40 flex items-center justify-center text-white shrink-0 shadow-lg shadow-fuchsia-950/40 transition-all active:scale-95"
            >
              {sendingChat ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>

          {emojiOpen && (
            <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setChatInput((text) => `${text}${emoji}`.slice(0, 400));
                    chatInputRef.current?.focus();
                  }}
                  aria-label={`Insert ${emoji}`}
                  className="w-9 h-9 shrink-0 rounded-lg hover:bg-white/10 text-lg leading-none transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          </div>
          )}

          {isSolo && !keyboardOpen ? (
          <div className="mx-auto flex w-fit max-w-full items-center gap-2 overflow-x-auto rounded-2xl border border-white/[0.08] bg-black/30 p-1.5 backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {isSolo && canPublishLocalMedia && room.mode !== 'AUDIO' && (
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label={!mediaActive ? 'Start camera' : cameraOff ? 'Turn camera on' : 'Turn camera off'}
                title={!mediaActive ? 'Start camera' : cameraOff ? 'Turn camera on' : 'Camera off'}
                className={`relative w-11 h-11 shrink-0 rounded-2xl backdrop-blur-md border flex items-center justify-center transition-all active:scale-95 ${
                  cameraInactive
                    ? 'bg-rose-500/80 border-rose-300/40 text-white'
                    : 'bg-[#232456]/90 border-white/15 text-white hover:bg-[#2E2F6E]'
                }`}
              >
                {cameraInactive ? (
                  <VideoOff className="w-4.5 h-4.5" />
                ) : (
                  <Video className="w-4.5 h-4.5" />
                )}
              </button>
            )}

            {isSolo && canPublishLocalMedia && (
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={!mediaActive ? 'Start microphone' : micMuted ? 'Unmute microphone' : 'Mute microphone'}
                title={!mediaActive ? 'Start microphone' : micMuted ? 'Unmute mic' : 'Mute mic'}
                className={`relative w-11 h-11 shrink-0 rounded-2xl border flex items-center justify-center transition-all active:scale-95 ${
                  micInactive
                    ? 'bg-rose-500/80 border-rose-300/40 text-white'
                    : 'bg-[#232456]/90 border-white/15 text-white hover:bg-[#2E2F6E]'
                }`}
              >
                {micInactive ? (
                  <MicOff className="w-4.5 h-4.5" />
                ) : (
                  <Mic className="w-4.5 h-4.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={focusChat}
              aria-label="Live chat"
              title="Live chat"
              aria-pressed={boardTab === 'chat'}
              className={`relative w-11 h-11 shrink-0 rounded-2xl ring-1 flex items-center justify-center transition-all active:scale-95 ${
                boardTab === 'chat'
                  ? 'bg-cyan-500/20 ring-cyan-300/40 text-cyan-100'
                  : 'bg-white/[0.07] text-white ring-white/10 hover:bg-white/[0.14]'
              }`}
            >
              <MessagesSquare className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                toggleGiftTray();
              }}
              disabled={isOfflineSimulated || !giftsAllowed || (giftTargets.length === 0 && !isOwnerHost)}
              aria-label="Browse gifts"
              title={
                !giftsAllowed
                  ? 'Gifts are turned off for this room'
                  : giftTargets.length === 0
                  ? isOwnerHost
                    ? 'Gift catalog — waiting for viewers'
                    : 'Wait for someone to join the stage'
                  : 'Send a gift'
              }
              className={`relative w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 ${
                showGiftTray
                  ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-[#1A1206]'
                  : 'bg-gradient-to-br from-pink-500 to-amber-400 hover:from-pink-400 hover:to-amber-300 text-white'
              }`}
            >
              <Gift className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowGamesModal(true)}
              aria-label="Mini games"
              title="Mini games"
              className="relative w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 flex items-center justify-center text-white transition-colors shadow-lg shadow-violet-900/30 active:scale-95"
            >
              <Gamepad2 className="w-4.5 h-4.5 text-violet-100" />
            </button>

            <button
              type="button"
              onClick={() => setViewersOpen(true)}
              aria-label="Viewer list"
              title="Viewers"
              className="relative w-11 h-11 shrink-0 rounded-2xl bg-white/[0.05] ring-1 ring-white/[0.08] backdrop-blur-xl hover:bg-white/[0.1] flex items-center justify-center text-white transition-colors active:scale-95"
            >
              <Users className="w-4.5 h-4.5" />
              {viewerProfiles.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-sky-500 text-[10px] font-bold flex items-center justify-center px-1 tabular-nums">
                  {viewerProfiles.length > 99 ? '99+' : viewerProfiles.length}
                </span>
              )}
            </button>

            {!isSolo && canModerateSeats && (
              <button
                type="button"
                onClick={() => setViewersOpen(true)}
                aria-label="Invite viewers"
                title="Invite viewers"
                className="relative w-11 h-11 shrink-0 rounded-2xl bg-white/[0.05] ring-1 ring-white/[0.08] backdrop-blur-xl hover:bg-white/[0.1] flex items-center justify-center text-white transition-colors active:scale-95"
              >
                <UserPlus className="w-4.5 h-4.5 text-cyan-300" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Live settings"
              title="Live settings"
              className="relative w-11 h-11 shrink-0 rounded-2xl bg-white/[0.05] ring-1 ring-white/[0.08] backdrop-blur-xl hover:bg-white/[0.1] flex items-center justify-center text-white transition-colors active:scale-95"
            >
              <SlidersHorizontal className="w-4.5 h-4.5" />
            </button>
          </div>
          ) : keyboardOpen ? null : (
            renderOptionStrip()
          )}
        </form>
        )}

        {/* Game/gift mode keeps the same compact option strip below the board */}
        {!isSolo && !keyboardOpen && (boardTab !== 'chat' || showGiftTray) && renderOptionStrip()}
      </div>

      {/* Games board is its OWN layer: above the seat layer (z-10) and chat
          (z-20), with internal scrolling and a fixed share of the viewport. */}
      {boardTab !== 'chat' && !showGiftTray && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-2xl px-3 pb-[calc(var(--safe-bottom)+0.75rem)]">
          <div className="gfx-sheet flex max-h-[min(480px,calc(100dvh-var(--safe-top)-1rem))] min-h-0 flex-col overflow-hidden rounded-2xl border border-violet-400/25 bg-[#0B0D16]/95 shadow-2xl backdrop-blur-2xl">
            {/* The boards were designed for a 200px dock: zoom scales the whole
                board (wheel, text, buttons) up without overflowing the width. */}
            <div className="flex min-h-0 flex-1 flex-col [zoom:1.05] sm:[zoom:1.15]">
              {gameBoardContent}
            </div>
          </div>
        </div>
      )}

      {/* Gift / Lucky tray is its own layer, separate from the seat/chat page */}
      {!isSolo && showGiftTray && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md px-3 pb-[calc(var(--safe-bottom)+0.75rem)]">
          <div className="gfx-sheet flex max-h-[300px] min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0D16]/95 shadow-2xl backdrop-blur-2xl">
            {giftTrayContent}
          </div>
        </div>
      )}

      {viewersOpen && (
        <div className="gfx-sheet absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0F111D]/95 backdrop-blur-2xl border-t border-white/15 px-4 pt-3 pb-[calc(var(--safe-bottom)+1rem)] max-h-[65vh] overflow-y-auto space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-sky-300" />
                Viewers
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                {room.viewerCount.toLocaleString()} watching · {viewerProfiles.length} connected to stream
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setViewersOpen(false);
                setKickTargetUid(null);
              }}
              aria-label="Close viewer list"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 flex items-center gap-2.5">
            <Avatar name={host.displayName} color={host.avatarColor} avatarUrl={host.avatarUrl} size="xs" isLiveRing={streamIsLive} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{host.displayName}</p>
              <p className="text-[10px] text-slate-400 truncate">@{host.username}</p>
            </div>
            <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-2 py-0.5 text-[9px] font-bold text-white">
              HOST
            </span>
          </div>

          {canModerateSeats && joinRequests.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-sky-300" />
                  Seat requests
                </span>
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[9px] tabular-nums text-slate-300">
                  {joinRequests.length}
                </span>
              </p>
              {joinRequests.map((req) => {
                const isMine = currentUser?.uid === req.uid;
                return (
                  <div
                    key={req.requestId}
                    className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={req.displayName} color={req.avatarColor} size="xs" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{req.displayName}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          @{req.username} · Seat {req.preferredSeatNumber ?? 'Any'}
                        </p>
                      </div>
                    </div>
                    {isMine ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-amber-300/90">
                          Yours
                        </span>
                        <button
                          type="button"
                          onClick={() => onRejectJoinRequest(room.roomId, req)}
                          aria-label="Cancel your seat request"
                          title="Cancel your seat request"
                          className="p-1.5 rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveJoinRequest(room.roomId, req)}
                          aria-label={`Approve ${req.displayName}`}
                          className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/35"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectJoinRequest(room.roomId, req)}
                          aria-label={`Reject ${req.displayName}`}
                          className="p-1.5 rounded-lg bg-rose-600/20 text-rose-300 hover:bg-rose-600/35"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canModerateSeats && viewerProfiles.length > 0 && (
            <p className="text-[10px] text-slate-500">
              Tap the send icon to invite a viewer. Followers get notified instantly.
            </p>
          )}

          {viewerProfiles.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No one is receiving the stream yet. Viewers appear here as soon as they connect.
            </p>
          ) : (
            <div className="space-y-2">
              {viewerProfiles
                .filter((viewer) => !blockedUids.includes(viewer.uid))
                .map((viewer) => {
                  const viewerIsMod = moderators.some((m) => m.uid === viewer.uid);
                  const isSelf = viewer.uid === currentUser?.uid;
                  const isFollowed = followingUids.includes(viewer.uid);
                  return (
                    <div
                      key={viewer.uid}
                      className="rounded-xl bg-white/[0.03] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        disabled={!viewer.profile}
                        onClick={() => {
                          if (viewer.profile) {
                            onOpenProfile(viewer.profile);
                            setViewersOpen(false);
                          }
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left disabled:cursor-default"
                      >
                        <Avatar name={viewer.displayName} color={viewer.avatarColor} avatarUrl={viewer.avatarUrl} size="xs" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate flex items-center gap-1">
                            <span className="truncate">{viewer.displayName}</span>
                            {isSelf && (
                              <span className="text-[9px] text-slate-400">(you)</span>
                            )}
                            {viewerIsMod && (
                              <span className="rounded bg-cyan-500/20 px-1 py-0.5 text-[8px] font-bold text-cyan-200">
                                MOD
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">@{viewer.username}</p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(viewer.uid)}
                            aria-pressed={isFollowed}
                            aria-label={
                              isFollowed
                                ? `Unfollow ${viewer.displayName}`
                                : `Follow ${viewer.displayName}`
                            }
                            title={isFollowed ? 'Following' : 'Follow'}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                              isFollowed
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                            }`}
                          >
                            {isFollowed ? (
                              <UserCheck className="w-3.5 h-3.5" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {canModerateSeats && !isSelf && (
                          <button
                            type="button"
                            onClick={() => onInviteViewer(viewer.uid)}
                            aria-label={`Invite ${viewer.displayName} to this room`}
                            title="Invite to room"
                            className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-300 hover:bg-sky-500/30 flex items-center justify-center transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(isOwnerHost || isAdminUser) && !isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              viewerIsMod
                                ? onRemoveModerator(room.roomId, viewer.uid)
                                : onAddModerator(room.roomId, viewer.uid)
                            }
                            aria-pressed={viewerIsMod}
                            aria-label={
                              viewerIsMod
                                ? `Remove ${viewer.displayName} as moderator`
                                : `Make ${viewer.displayName} a moderator`
                            }
                            title={viewerIsMod ? 'Remove moderator' : 'Make moderator'}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                              viewerIsMod
                                ? 'bg-cyan-500/25 text-cyan-200'
                                : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canModerateSeats && !isSelf && (
                          <button
                            type="button"
                            onClick={() => handleKickViewer(viewer.uid)}
                            aria-label={`Remove ${viewer.displayName} from the room`}
                            className={`shrink-0 rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                              kickTargetUid === viewer.uid
                                ? 'bg-rose-600 text-white'
                                : 'bg-rose-600/15 text-rose-300 hover:bg-rose-600/30'
                            }`}
                          >
                            {kickTargetUid === viewer.uid ? 'Confirm' : (
                              <span className="inline-flex items-center gap-1">
                                <UserX className="w-3 h-3" />
                                Remove
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Live settings bottom sheet */}
      {settingsOpen && (
        <div className="gfx-sheet absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0F111D]/95 backdrop-blur-2xl border-t border-violet-500/25 px-3 pt-2 pb-[calc(var(--safe-bottom)+0.75rem)] max-h-[62vh] overflow-y-auto space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[13px] font-bold text-white flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-violet-300" />
                Live settings
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {canEditRoomSettings
                  ? 'Changes apply to everyone in this room.'
                  : 'Only the host can change room settings.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="Close settings"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {canPublishLocalMedia && (
            <div className="space-y-3">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-cyan-300" /> Devices
              </h4>

              {room.mode !== 'AUDIO' && (
                <label className="block">
                  <span className="text-[11px] font-medium text-slate-300">Camera</span>
                  <select
                    value={mediaPrefs.cameraId}
                    onChange={(e) => void applyMediaPrefs({ cameraId: e.target.value })}
                    disabled={isOfflineSimulated}
                    className="mt-1 w-full h-10 rounded-xl bg-black/45 border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-cyan-400/60"
                  >
                    <option value="">Auto (front camera)</option>
                    {cameraDevices.map((device, idx) => (
                      <option key={device.deviceId || idx} value={device.deviceId}>
                        {device.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="text-[11px] font-medium text-slate-300">Microphone</span>
                <select
                  value={mediaPrefs.micId}
                  onChange={(e) => void applyMediaPrefs({ micId: e.target.value })}
                  disabled={isOfflineSimulated}
                  className="mt-1 w-full h-10 rounded-xl bg-black/45 border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-cyan-400/60"
                >
                  <option value="">Auto (default microphone)</option>
                  {micDevices.map((device, idx) => (
                    <option key={device.deviceId || idx} value={device.deviceId}>
                      {device.label || `Microphone ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </label>

              {(cameraDevices.length === 0 || micDevices.some((d) => !d.label)) && (
                <p className="text-[10px] text-amber-200/90">
                  Device names appear after you allow camera / microphone access.
                </p>
              )}

              {room.mode !== 'AUDIO' && (
                <div>
                  <span className="text-[11px] font-medium text-slate-300">Video quality</span>
                  <div className="mt-1 grid grid-cols-4 gap-1.5">
                    {VIDEO_QUALITIES.map((quality) => (
                      <button
                        key={quality}
                        type="button"
                        onClick={() => void applyMediaPrefs({ quality })}
                        className={`h-9 rounded-lg border text-[11px] font-bold transition-colors ${
                          mediaPrefs.quality === quality
                            ? 'border-cyan-300/60 bg-cyan-400/20 text-cyan-100'
                            : 'border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        {quality}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Switching quality restarts the stream briefly.</p>
                </div>
              )}

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 pt-1">Audio</h4>
                <button
                  type="button"
                  onClick={() =>
                    void applyMediaPrefs({ noiseSuppression: !mediaPrefs.noiseSuppression })
                  }
                  aria-pressed={mediaPrefs.noiseSuppression}
                  className="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-3 flex items-center justify-between transition-colors"
                >
                  <span className="text-xs text-slate-200">Noise suppression</span>
                  <span
                    className={`relative h-5 w-9 rounded-full transition-colors ${
                      mediaPrefs.noiseSuppression ? 'bg-emerald-500' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                        mediaPrefs.noiseSuppression ? 'left-[18px]' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void applyMediaPrefs({ echoCancellation: !mediaPrefs.echoCancellation })
                  }
                  aria-pressed={mediaPrefs.echoCancellation}
                  className="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-3 flex items-center justify-between transition-colors"
                >
                  <span className="text-xs text-slate-200">Echo cancellation</span>
                  <span
                    className={`relative h-5 w-9 rounded-full transition-colors ${
                      mediaPrefs.echoCancellation ? 'bg-emerald-500' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                        mediaPrefs.echoCancellation ? 'left-[18px]' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
                {room.mode !== 'AUDIO' && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...mediaPrefs, mirror: !mediaPrefs.mirror };
                      setMediaPrefs(next);
                      saveMediaPrefs(next);
                    }}
                    aria-pressed={mediaPrefs.mirror}
                    className="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-3 flex items-center justify-between transition-colors"
                  >
                    <span className="text-xs text-slate-200">Mirror self-view</span>
                    <span
                      className={`relative h-5 w-9 rounded-full transition-colors ${
                        mediaPrefs.mirror ? 'bg-emerald-500' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                          mediaPrefs.mirror ? 'left-[18px]' : 'left-0.5'
                        }`}
                      />
                    </span>
                  </button>
                )}
              </div>

              {mediaError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 space-y-2">
                  <p className="text-[11px] text-rose-200">{mediaError}</p>
                  <button
                    type="button"
                    onClick={() => void startOrRestartMedia(cameraFacing)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500 hover:bg-rose-400 px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}

          {isParticipant && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Playback</h4>
              <button
                type="button"
                onClick={() => setRemoteMuted((m) => !m)}
                className="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-3 flex items-center justify-between transition-colors"
              >
                <span className="text-xs text-slate-200">Room sound</span>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${remoteMuted ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {remoteMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {remoteMuted ? 'Muted' : 'On'}
                </span>
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Room</span>
              {!canEditRoomSettings && (
                <span className="text-[9px] normal-case tracking-normal text-slate-500">
                  Host controls
                </span>
              )}
            </h4>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 space-y-1.5 text-[11px] text-slate-300">
              <SettingToggle
                label="Privacy"
                value={!room.isPrivateFollowersOnly}
                onLabel="Public"
                offLabel="Followers only"
                disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                onToggle={() =>
                  void updateSetting(
                    room.isPrivateFollowersOnly ? 'Room is now public.' : 'Room is now followers only.',
                    { isPrivateFollowersOnly: !room.isPrivateFollowersOnly }
                  )
                }
              />
              <div className="flex items-center justify-between gap-2 py-1">
                <span>Mode</span>
                <select
                  value={room.mode}
                  disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                  onChange={(event) =>
                    void updateSetting('Room mode changed.', {
                      mode: event.target.value as RoomMode,
                    })
                  }
                  className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] font-semibold text-white focus:outline-none focus:border-violet-400/60 disabled:opacity-50"
                >
                  <option value="VIDEO">Video live</option>
                  <option value="AUDIO">Audio board</option>
                  <option value="MULTI_GUEST">Multi-guest board</option>
                </select>
              </div>
              {!isSolo && (
                <>
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span>Seats</span>
                    <span className="flex items-center gap-1.5">
                      <span className="font-semibold text-white">
                        {occupiedCount}/{seats.length} occupied
                      </span>
                      <select
                        value={[7, 15, 24].includes(Number(room.seatCount)) ? Number(room.seatCount) : 7}
                        disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          void updateSetting(`Seat capacity set to ${next}.`, { seatCount: next });
                        }}
                        className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] font-semibold text-white focus:outline-none focus:border-violet-400/60 disabled:opacity-50"
                      >
                        <option value={7}>7</option>
                        <option value={15}>15</option>
                        <option value={24}>24</option>
                      </select>
                    </span>
                  </div>
                  <SettingToggle
                    label="Guest requests"
                    value={allowGuestRequests}
                    onLabel="Allowed"
                    offLabel="Closed"
                    disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                    onToggle={() =>
                      void updateSetting(
                        allowGuestRequests ? 'Guest requests closed.' : 'Guest requests allowed.',
                        { allowGuestRequests: !allowGuestRequests }
                      )
                    }
                  />
                  <SettingToggle
                    label="Seat approval"
                    value={hostApprovalForGuests}
                    onLabel="Host approval"
                    offLabel="Auto approve"
                    disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                    onToggle={() =>
                      void updateSetting(
                        hostApprovalForGuests
                          ? 'Guests can now join seats without approval.'
                          : 'Host approval is now required.',
                        { hostApprovalForGuests: !hostApprovalForGuests }
                      )
                    }
                  />
                </>
              )}
              <SettingToggle
                label="Viewer chat"
                value={allowViewerComments}
                onLabel="Allowed"
                offLabel="Read only"
                disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                onToggle={() =>
                  void updateSetting(
                    allowViewerComments ? 'Viewer chat is now read only.' : 'Viewer chat is now allowed.',
                    { allowViewerComments: !allowViewerComments }
                  )
                }
              />
              <SettingToggle
                label="Gifts"
                value={allowGifts}
                onLabel="Allowed"
                offLabel="Disabled"
                disabled={!canEditRoomSettings || settingsBusy || isOfflineSimulated}
                onToggle={() =>
                  void updateSetting(
                    allowGifts ? 'Gifts are now disabled.' : 'Gifts are now allowed.',
                    { allowGifts: !allowGifts }
                  )
                }
              />
              {canEditRoomSettings && (
                <div className="pt-1 border-t border-white/[0.06]">
                  <p className="flex items-center justify-between gap-2 mb-1.5">
                    <span>Moderators</span>
                    <span className="font-semibold text-white">
                      {moderators.length === 0 ? 'None yet' : `${moderators.length} assigned`}
                    </span>
                  </p>
                  {moderators.length > 0 && (
                    <div className="space-y-1 mb-1.5">
                      {moderators.map((mod) => (
                        <div
                          key={mod.uid}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2 py-1"
                        >
                          <span className="truncate text-[11px] text-white">
                            {mod.displayName || mod.username}
                          </span>
                          <button
                            type="button"
                            disabled={isOfflineSimulated}
                            onClick={() => onRemoveModerator(room.roomId, mod.uid)}
                            className="shrink-0 text-[10px] font-bold text-rose-300 hover:text-rose-200 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={settingsModTarget}
                      onChange={(event) => setSettingsModTarget(event.target.value)}
                      disabled={isOfflineSimulated}
                      className="min-w-0 flex-1 h-8 rounded-lg border border-white/10 bg-black/40 px-2 text-[11px] text-white focus:outline-none disabled:opacity-50"
                    >
                      <option value="">Select a viewer…</option>
                      {viewerUids
                        .filter((uid) => uid !== room.hostUid && !moderators.some((m) => m.uid === uid))
                        .map((uid) => {
                          const person = users.find((u) => u.uid === uid);
                          return (
                            <option key={uid} value={uid}>
                              {person?.displayName || person?.username || uid.slice(0, 8)}
                            </option>
                          );
                        })}
                    </select>
                    <button
                      type="button"
                      disabled={!settingsModTarget || isOfflineSimulated}
                      onClick={() => {
                        onAddModerator(room.roomId, settingsModTarget);
                        setSettingsModTarget('');
                      }}
                      className="h-8 shrink-0 rounded-lg bg-violet-500/20 px-3 text-[11px] font-bold text-violet-200 hover:bg-violet-500/30 disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
              {settingsBusy && (
                <p className="text-[10px] text-violet-200/80 pt-0.5">Saving…</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Games Selection Modal */}
      {showGamesModal && (
        <div className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0F111D]/95 backdrop-blur-2xl border-t border-violet-500/20 p-4 sm:p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-violet-600/20 text-violet-300">
                <Gamepad2 className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-white">Live Room Games</h3>
                <p className="text-[11px] text-slate-400">Play multiplayer games right inside the live stage</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGamesModal(false)}
              aria-label="Close games panel"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setBoardTab('fruit');
                setShowGiftTray(false);
                          setShowGamesModal(false);
              }}
              className="flex items-start gap-3 p-3 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-[#101420] to-[#0D101A] border border-emerald-500/30 hover:border-emerald-400/60 text-left transition-all group"
            >
              <span className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 group-hover:scale-105 transition-transform shrink-0">
                <Cherry className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">Fruit Manor</p>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">Pick fruit multipliers with live room</p>
                <span className="inline-block mt-2 px-1.5 py-0.5 rounded-md bg-emerald-400/10 text-emerald-300 text-[9px] font-semibold">
                  Live Multiplayer
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setBoardTab('golden');
                setShowGiftTray(false);
                          setShowGamesModal(false);
              }}
              className="flex items-start gap-3 p-3 rounded-2xl bg-gradient-to-br from-amber-950/40 via-[#101420] to-[#0D101A] border border-amber-500/30 hover:border-amber-400/60 text-left transition-all group"
            >
              <span className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 group-hover:scale-105 transition-transform shrink-0">
                <Flower2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Golden Flower</p>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">Three-card poker — shared live pot</p>
                <span className="inline-block mt-2 px-1.5 py-0.5 rounded-md bg-amber-400/10 text-amber-300 text-[9px] font-semibold">
                  Live Multiplayer
                </span>
              </div>
            </button>
          </div>

          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-3 text-center">
            <p className="text-[11px] text-slate-400">
              Playing inside the live room allows host, guests and viewers to bet together with instant win alerts!
            </p>
          </div>
        </div>
      )}

      {/* Seat action sheet — host taps a guest seat (Poppo-style bottom sheet) */}
      {actionSheetSeat && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4"
          onClick={() => setActionSheetSeat(null)}
          role="dialog"
          aria-modal="true"
        >
          {/* Transparent backdrop — room stays fully visible; click anywhere to close */}
          <div className="absolute inset-0" />
          <div
            className="gfx-sheet relative w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#0B0D16]/95 px-3 pt-3 pb-3 shadow-2xl backdrop-blur-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-violet-500/30 to-fuchsia-500/20 text-violet-200">
                <Armchair className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-bold text-white">
                  Seat {actionSheetSeat.seatNumber}
                  {actionSheetSeat.occupantName ? ` · ${actionSheetSeat.occupantName}` : ''}
                </p>
                <p className="text-[9px] text-slate-400">
                  {actionSheetSeat.status === 'OCCUPIED' ? 'Seat options' : 'Empty seat'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionSheetSeat(null)}
                aria-label="Close seat options"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.07] text-slate-300 hover:bg-white/[0.14]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="space-y-1.5">
              {actionSheetSeat.occupantUid === currentUser?.uid ? (
                /* Own seat: change seat / leave the stage */
                <>
                  {seats.filter((s) => s.status === 'AVAILABLE' && !s.isLocked).length === 0 ? (
                    <p className="rounded-xl bg-white/[0.04] px-3 py-2.5 text-center text-[13px] text-slate-400">
                      No free seats right now.
                    </p>
                  ) : (
                    seats
                      .filter((s) => s.status === 'AVAILABLE' && !s.isLocked)
                      .map((s) => (
                        <button
                          key={s.seatNumber}
                          type="button"
                          disabled={isOfflineSimulated}
                          onClick={() => {
                            onMoveSeat(room.roomId, actionSheetSeat.seatNumber, s.seatNumber);
                            setActionSheetSeat(null);
                          }}
                          className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                        >
                          Move to Seat {s.seatNumber}
                        </button>
                      ))
                  )}
                  <button
                    type="button"
                    disabled={isOfflineSimulated}
                    onClick={() => {
                      onLeaveSeat(room.roomId, actionSheetSeat.seatNumber);
                      setActionSheetSeat(null);
                    }}
                    className="w-full rounded-xl bg-rose-500/10 px-3 py-2.5 text-center text-[13px] font-medium text-rose-300 ring-1 ring-rose-400/25 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
                  >
                    Leave the stage
                  </button>
                </>
              ) : actionSheetSeat.status === 'OCCUPIED' && actionSheetSeat.occupantUid && (
                <>
                  <button
                    type="button"
                    disabled={isOfflineSimulated}
                    onClick={() => {
                      onToggleMuteGuest(room.roomId, actionSheetSeat);
                      setActionSheetSeat(null);
                    }}
                    className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                  >
                    {actionSheetSeat.isMuted ? 'Unmute mic' : 'Mute mic'}
                  </button>
                  <button
                    type="button"
                    disabled={isOfflineSimulated}
                    onClick={() => {
                      onToggleSeatLock(room.roomId, actionSheetSeat);
                      setActionSheetSeat(null);
                    }}
                    className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                  >
                    {actionSheetSeat.isLocked === true ? 'Unlock seat' : 'Lock seat'}
                  </button>
                  {actionSheetSeat.occupantUid !== currentUser?.uid && (
                    <button
                      type="button"
                      disabled={isOfflineSimulated}
                      onClick={() => {
                        onRemoveGuest(room.roomId, actionSheetSeat.seatNumber);
                        setActionSheetSeat(null);
                      }}
                      className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                    >
                      Leave the seat
                    </button>
                  )}
                  {!moderators.some((m) => m.uid === actionSheetSeat.occupantUid) && (
                    <button
                      type="button"
                      disabled={isOfflineSimulated}
                      onClick={() => {
                        onAddModerator(room.roomId, actionSheetSeat.occupantUid);
                        setActionSheetSeat(null);
                      }}
                      className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                    >
                      Set up an administrator
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isOfflineSimulated}
                    onClick={() => {
                      onKickViewer(room.roomId, actionSheetSeat.occupantUid);
                      setActionSheetSeat(null);
                    }}
                    className="w-full rounded-xl bg-rose-500/10 px-3 py-2.5 text-center text-[13px] font-medium text-rose-300 ring-1 ring-rose-400/25 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
                  >
                    Remove from the room
                  </button>
                </>
              )}
              {actionSheetSeat.status !== 'OCCUPIED' && (
                <button
                  type="button"
                  disabled={isOfflineSimulated}
                  onClick={() => {
                    onToggleSeatLock(room.roomId, actionSheetSeat);
                    setActionSheetSeat(null);
                  }}
                  className="w-full rounded-xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                >
                  {actionSheetSeat.status === 'LOCKED' || actionSheetSeat.isLocked === true
                    ? 'Unlock seat'
                    : 'Lock seat'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* End Live Confirmation Dialog */}
      {confirmEndOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-live-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#121521] border border-white/12 p-6 space-y-4">
            <h3
              id="end-live-title"
              className="font-display text-lg font-bold text-white"
            >
              End live broadcast?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your broadcast and every seated guest&apos;s camera and microphone will
              stop. The room will end for everyone.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
              >
                Keep Streaming
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmEndOpen(false);
                  stopLocalMedia();
                  await onEndRoom(room.roomId);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
              >
                End Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
