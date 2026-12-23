import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WifiOff, RefreshCw, Loader2, Megaphone, X } from 'lucide-react';
import { assertCleanText } from './lib/profanity';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AccountPromotionRecord,
  AnnouncementRecord,
  AppSection,
  ChatSendPayload,
  Conversation,
  ConversationPrefs,
  CreateLiveRoomPayload,
  DirectMessage,
  FriendRequest,
  GiftCatalogItem,
  GuestSeat,
  JoinRequest,
  LiveRoom,
  NotificationItem,
  ReportRecord,
  RoomCategory,
  RoomComment,
  RoomMode,
  NotificationPrefs,
  ToastMessage,
  UserProfile,
  UserSettings,
  WalletTransaction,
} from './types/app';
import { GIFT_CATALOG } from './data/gifts';
import {
  FRAME_CHANGE_EVENT,
  syncFrameStateFromServer,
} from './data/profileFrames';
import { computeLevel, effectiveGiftedCoins, recordGiftedCoins } from './lib/honor';
import {
  NAME_FRAME_CHANGE_EVENT,
  syncNameFrameStateFromServer,
} from './data/profileNameFrames';
import type { LuckyGiftBox, LuckyRollV2 as LuckyRoll } from './data/luckyGifts';
import { auth, firestoreReady } from './lib/firebase';
import {
  addRoomModeratorDoc,
  adjustRoomViewerCountDoc,
  approveJoinRequestDoc,
  completeUserOnboarding,
  createLiveRoomDoc,
  deleteRoomMessageDoc,
  endLiveRoomDoc,
  fetchUserProfile,
  findMyLiveRoomDoc,
  isAdminBootstrapEmail,
  leaveRoomSeatDoc,
  isBdAgentProfile,
  normalizeSeatCount,
  postRoomMessageDoc,
  promoteUserDoc,
  registerWithEmailPassword,
  rejectJoinRequestDoc,
  reloadCurrentAuthUser,
  removeRoomModeratorDoc,
  removeRoomViewerDoc,
  requestRoomSeatDoc,
  resendVerificationEmail,
  resolveReportDoc,
  sendLuckyGiftTransaction,
  sendPasswordReset,
  sendVirtualGiftTransaction,
  settleAgencyDailyRewardShares,
  transferCoins,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  submitReportDoc,
  subscribeActiveAnnouncement,
  subscribeFollowsAndBlocks,
  subscribeFollowerUids,
  subscribeVisitorUids,
  incrementProfileVisitors,
  heartbeatLiveRoom,
  subscribeLiveRoomDoc,
  subscribeLiveRooms,
  subscribePromotions,
  subscribePublicUsers,
  subscribeReports,
  subscribeRoomDetails,
  subscribeUserSettings,
  subscribeWalletBalance,
  subscribeWalletTransactions,
  saveUserSettings,
  toggleBlockDoc,
  toggleFollowDoc,
  bumpRewardProgress,
  bumpRewardProgressMany,
  updateOwnProfile,
  updateRoomSettingsDoc,
  updateSeatStateDoc,
} from './lib/firestoreService';
import { flushArcadeCredits } from './games/arcade/wallet';
import { initFCMForUser, onForegroundMessage } from './lib/fcm';
import { canActorTransitionRole } from './lib/rolePolicy';
import { isRoomLiveNow } from './lib/roomLiveness';
import { classifySyncError, subscribeSyncStatus, type SyncStatus } from './lib/sync';
import {
  acceptFriendRequestDoc,
  declineFriendRequestDoc,
  markNotificationReadDoc,
  markNotificationsReadDoc,
  sendFriendRequestDoc,
  sendLiveInviteDoc,
  setConversationPrefDoc,
  startPresenceHeartbeat,
  subscribeConversationPrefs,
  subscribeFriendRequests,
  subscribePresence,
  subscribeUserNotifications,
  uploadChatMedia,
} from './lib/chatService';
import {
  deleteMessage,
  fetchMessages,
  getOrCreateConversation,
  listConversations,
  markConversationAsRead,
  sendMessage,
  sendTyping,
  subscribeConversationList,
  subscribeNewMessages,
  subscribeTyping,
} from './services/messagesService';
import { SidebarNav } from './components/layout/SidebarNav';
import { MobileBottomBar, MobileTopBar } from './components/layout/MobileNav';
import { RightRail } from './components/layout/RightRail';
import { DiscoverView } from './components/views/DiscoverView';
import { FriendsView } from './components/views/FriendsView';
import { LiveRoomView } from './components/views/LiveRoomView';
import { WalletView } from './components/views/WalletView';
import { AgencyRewardView } from './components/views/AgencyRewardView';
import { CoinsTradingView } from './components/views/CoinsTradingView';
import { AgentDirectoryView } from './components/views/AgentDirectoryView';
import { MessagesView } from './components/views/MessagesView';
import { FruitManorView } from './components/views/FruitManorView';
import { GamesView } from './components/views/GamesView';
import { GameHistoryView } from './components/views/GameHistoryView';
import { GoldenFlowerView } from './components/views/GoldenFlowerView';
import { GfHistoryView } from './components/views/GfHistoryView';
import { CoinFlipView } from './components/views/CoinFlipView';
import { FoodFeastView } from './components/views/FoodFeastView';
import { PlinkoView } from './components/views/PlinkoView';
import { HiLoView } from './components/views/HiLoView';
import { RouletteView } from './components/views/RouletteView';
import { ProfileView } from './components/views/ProfileView';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { EditProfileView } from './components/views/EditProfileView';
import { SettingsView } from './components/views/SettingsView';
import { HonorLevelView } from './components/views/HonorLevelView';
import { AdminPanelView } from './components/views/AdminPanelView';
import { AgentPromoteView } from './components/views/AgentPromoteView';
import { RankView } from './components/views/RankView';
import { AgentRankingView } from './components/views/AgentRankingView';
import { SuperAgencyManagementView } from './components/views/SuperAgencyManagementView';
import { InviteView } from './components/views/InviteView';
import { InviteAgentView } from './components/views/InviteAgentView';
import { StoreView } from './components/views/StoreView';
import { DepositView } from './components/views/DepositView';
import { CoinsConvertView } from './components/views/CoinsConvertView';
import { MyAgentView } from './components/views/MyAgentView';
import { SalaryView } from './components/views/SalaryView';
import { RewardView } from './components/views/RewardView';
import { SignInView } from './components/views/SignInView';
import { GoLiveModal } from './components/modals/GoLiveModal';
import { AuthModal } from './components/modals/AuthModal';
import { UserProfileModal } from './components/modals/UserProfileModal';
import {
  NotificationsDrawer,
  ReportModal,
} from './components/modals/NotificationsAndReport';
import { ToastContainer } from './components/ui/ToastContainer';

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('discover');

  // Firebase Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  // Live Firestore Collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoomDoc, setActiveRoomDoc] = useState<LiveRoom | null>(null);
  const [activeSeats, setActiveSeats] = useState<GuestSeat[]>([]);
  const [activeJoinRequests, setActiveJoinRequests] = useState<JoinRequest[]>([]);
  const [activeComments, setActiveComments] = useState<RoomComment[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<RoomCategory>('All');
  const [selectedMode, setSelectedMode] = useState<'ALL' | RoomMode>('ALL');

  // User-scoped Firestore State
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [followerUids, setFollowerUids] = useState<string[]>([]);
  const [visitorUids, setVisitorUids] = useState<string[]>([]);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);
  const visitedProfilesRef = useRef<Set<string>>(new Set());
  const deepLinkHandledRef = useRef(false);
  const roomDeepLinkHandledRef = useRef(false);
  const walletReturnRef = useRef<AppSection>('profile');
  const adminReturnRef = useRef<AppSection>('profile');

  // Android/browser Back: every section (and live room) change becomes a
  // history entry, so the hardware Back button navigates inside the app
  // instead of closing it. The initial entry is replaced, never duplicated.
  const historySeededRef = useRef(false);
  useEffect(() => {
    const state = { section: activeSection, roomId: activeRoomId };
    if (!historySeededRef.current) {
      historySeededRef.current = true;
      window.history.replaceState(state, '');
      return;
    }
    const current = window.history.state as { section?: AppSection; roomId?: string | null } | null;
    if (current?.section === state.section && (current?.roomId ?? null) === state.roomId) {
      return;
    }
    window.history.pushState(state, '');
  }, [activeSection, activeRoomId]);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const state = event.state as { section?: AppSection; roomId?: string | null } | null;
      setActiveRoomId(state?.roomId ?? null);
      setActiveSection(state?.section ?? 'discover');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [coinBalance, setCoinBalance] = useState<number>(0);
  const [diamondBalance, setDiamondBalance] = useState<number>(0);
  const [tradingCoinBalance, setTradingCoinBalance] = useState<number>(0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeDirectMessages, setActiveDirectMessages] = useState<DirectMessage[]>([]);
  // Profile Coins / Diamonds shortcuts open narrow wallet pages.
  const [walletCoinsOnly, setWalletCoinsOnly] = useState(false);
  const [walletDiamondsOnly, setWalletDiamondsOnly] = useState(false);
  const [conversationPrefs, setConversationPrefs] = useState<ConversationPrefs[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [presence, setPresence] = useState<Record<string, number>>({});
  const [typingUid, setTypingUid] = useState<string | null>(null);
  const [usersReady, setUsersReady] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [promotions, setPromotions] = useState<AccountPromotionRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementRecord | null>(null);
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);

  // Modals & Drawers
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [inspectedUser, setInspectedUser] = useState<UserProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'ROOM' | 'USER';
    id: string;
    label: string;
  } | null>(null);

  // Online-first connectivity monitoring + simulator toggle
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [offlineSimulated, setOfflineSimulated] = useState(false);
  const isOffline = browserOffline || offlineSimulated;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = (
    title: string,
    description?: string,
    tone: ToastMessage['tone'] = 'info'
  ) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const isAdminUser = Boolean(isAdminBootstrapEmail(firebaseUser?.email));
  const isBdAgent = isBdAgentProfile(currentUser);
  // Verification is offered inside Profile > Settings instead of blocking the app.
  const needsEmailVerification = false;

  // Connectivity listeners
  useEffect(() => {
    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const syncSignedInProfile = async (fbUser: User) => {
    setIsEmailVerified(Boolean(fbUser.emailVerified));
    // Email verification no longer blocks entry: unverified users can use the
    // app and verify later from Profile > Settings.
    const profile = await fetchUserProfile(fbUser.uid);
    if (profile) {
      setCurrentUser(profile);
      setNeedsOnboarding(false);
    } else {
      setCurrentUser(null);
      setNeedsOnboarding(true);
    }
  };

  // 1. Firebase Auth state subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setIsEmailVerified(false);
        setCurrentUser(null);
        setNeedsOnboarding(false);
        setFollowingUids([]);
        setBlockedUids([]);
        setCoinBalance(0);
        setDiamondBalance(0);
        setTradingCoinBalance(0);
        setTransactions([]);
        setConversations([]);
        setActiveConversationId(null);
        setConversationPrefs([]);
        setFriendRequests([]);
        setPresence({});
        setTypingUid(null);
        setNotifications([]);
        setUserSettings(null);
        setPromotions([]);
        setReports([]);
        setAuthReady(true);
        return;
      }

      try {
        // The profile read touches Firestore — wait for the one-time
        // persistence purge so the instance never starts mid-clear.
        await firestoreReady;
        await syncSignedInProfile(fbUser);
        void initFCMForUser(fbUser.uid);
      } catch (error) {
        if (classifySyncError(error) === 'fatal') {
          pushToast(
            'Profile lookup error',
            error instanceof Error ? error.message : 'Unable to load profile.',
            'error'
          );
        }
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    paused: false,
    reason: null,
    retryAt: 0,
  });
  useEffect(() => subscribeSyncStatus(setSyncStatus), []);

  const prevSyncPausedRef = useRef(false);
  useEffect(() => {
    const wasPaused = prevSyncPausedRef.current;
    prevSyncPausedRef.current = syncStatus.paused;
    if (wasPaused && !syncStatus.paused && firebaseUser && !currentUser) {
      void syncSignedInProfile(firebaseUser).catch(() => undefined);
    }
  }, [syncStatus.paused, firebaseUser?.uid, currentUser?.uid]);

  const handleRefreshVerification = async () => {
    const refreshed = await reloadCurrentAuthUser();
    if (!refreshed) return;
    setFirebaseUser(refreshed);
    setIsEmailVerified(Boolean(refreshed.emailVerified));
    if (!refreshed.emailVerified) {
      throw new Error(
        'Email is still not verified yet. Please click the link sent to your inbox first.'
      );
    }
    await syncSignedInProfile(refreshed);
    pushToast('Email verified!', 'You can now complete your profile.', 'success');
  };

  // 2. Public liveRooms & users subscriptions
  // Purchased frames are permanent: hydrate local state from the profile so a
  // reinstall / new device restores every owned frame without a re-purchase.
  useEffect(() => {
    if (!currentUser?.uid) return;
    syncFrameStateFromServer(currentUser.uid, {
      frameId: currentUser.frameId,
      ownedFrameIds: currentUser.ownedFrameIds,
    });
    syncNameFrameStateFromServer(currentUser.uid, {
      nameFrameId: currentUser.nameFrameId,
      ownedNameFrameIds: currentUser.ownedNameFrameIds,
    });
    try {
      window.dispatchEvent(new CustomEvent(FRAME_CHANGE_EVENT, { detail: { uid: currentUser.uid } }));
      window.dispatchEvent(
        new CustomEvent(NAME_FRAME_CHANGE_EVENT, { detail: { uid: currentUser.uid } })
      );
    } catch {
      /* ignore */
    }
  }, [currentUser]);

  useEffect(() => {
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    // Wait for the one-time persistence purge (if any) so the Firestore
    // instance never starts while IndexedDB is being cleared.
    void firestoreReady.then(() => {
      if (cancelled) return;

      unsubs.push(
        subscribePublicUsers(
          (list) => {
            setUsers(list);
            setUsersReady(true);
            setUsersError(null);
            if (firebaseUser) {
              const mine = list.find((u) => u.uid === firebaseUser.uid);
              if (mine) setCurrentUser(mine);
            }
          },
          (err) => {
            setUsersReady(true);
            setUsersError('Creator directory could not be loaded. Pull to refresh or reconnect.');
            pushToast('Users sync error', err.message, 'error');
          }
        )
      );

      unsubs.push(
        subscribeLiveRooms(
          (list) => setRooms(list),
          (err) => pushToast('Live rooms sync error', err.message, 'error')
        )
      );
    });

    return () => {
      cancelled = true;
      unsubs.forEach((unsub) => unsub());
    };
  }, [firebaseUser?.uid]);

  // 3. Authenticated user subscriptions (Wallet, Follows/Blocks, Conversations, Promotions, Reports)
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser) return;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    // Wait for the one-time persistence purge so the wallet listener (and the
    // arcade-credit flush below) never race an IndexedDB clear.
    void firestoreReady.then(() => {
      if (cancelled) return;

      unsubs.push(
        subscribeWalletBalance(currentUser.uid, (coins, diamonds, tradingCoins) => {
          setCoinBalance(coins);
          setDiamondBalance(diamonds);
          setTradingCoinBalance(tradingCoins);
        })
      );
      // Flush any arcade win/refund credits that failed earlier (e.g. before
      // the rules fix). Safe to call repeatedly; only retries queued items.
      void flushArcadeCredits(currentUser.uid);

      unsubs.push(
        subscribeFollowsAndBlocks(
          currentUser.uid,
          (f) => setFollowingUids(f),
          (b) => setBlockedUids(b)
        )
      );

      unsubs.push(subscribeFollowerUids(currentUser.uid, setFollowerUids));
      unsubs.push(subscribeVisitorUids(currentUser.uid, setVisitorUids));
      unsubs.push(subscribeFriendRequests(currentUser.uid, setFriendRequests));
      unsubs.push(subscribeConversationPrefs(currentUser.uid, setConversationPrefs));
      unsubs.push(subscribeUserNotifications(currentUser.uid, setNotifications));
      unsubs.push(subscribeUserSettings(currentUser.uid, setUserSettings));
    });

    return () => {
      cancelled = true;
      unsubs.forEach((unsub) => unsub());
    };
  }, [authReady, firebaseUser?.uid, currentUser?.uid, currentUser?.accountType, isAdminUser]);

  // 3b. DM conversations — Supabase (list + realtime row changes).
  // Prefs (pin/mute/archive) stay on Firestore; messages live on Supabase.
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!authReady || !uid) return;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    void (async () => {
      try {
        const initial = await listConversations(uid);
        if (cancelled) return;
        setConversations(initial);
      } catch (err) {
        // Surface the failure instead of silently showing an empty inbox.
        if (!cancelled) {
          pushToast(
            'Messages unavailable',
            err instanceof Error ? err.message : 'Could not load conversations.',
            'warning'
          );
        }
      }
      if (cancelled) return;
      unsubs.push(
        subscribeConversationList(uid, (conv) => {
          setConversations((prev) => {
            const idx = prev.findIndex(
              (c) => c.conversationId === conv.conversationId
            );
            if (idx === -1) {
              return [conv, ...prev];
            }
            const next = [...prev];
            next[idx] = conv;
            return next;
          });
        })
      );
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((unsub) => unsub());
    };
  }, [authReady, currentUser?.uid]);

  // Presence heartbeat + directory (real online status only).
  useEffect(() => {
    if (!currentUser) {
      setPresence({});
      return;
    }
    let cancelled = false;
    let stopHeartbeat: (() => void) | null = null;
    let unsubPresence: (() => void) | null = null;

    void firestoreReady.then(() => {
      if (cancelled) return;
      stopHeartbeat = startPresenceHeartbeat(currentUser.uid);
      unsubPresence = subscribePresence((records) => {
        setPresence(
          Object.fromEntries(records.map((r) => [r.uid, r.lastSeenMs]))
        );
      });
    });

    return () => {
      cancelled = true;
      stopHeartbeat?.();
      unsubPresence?.();
    };
  }, [currentUser?.uid]);

  // 30-day deposit qualified agency reward shares: settle completed days once
  // per session for Super Agents and Agents. Deterministic per-day share docs
  // make repeated runs (or a second tab) no-ops.
  useEffect(() => {
    if (!currentUser || isOffline) return;
    if (currentUser.accountType !== 'SP' && currentUser.accountType !== 'AGENT') {
      return;
    }
    let cancelled = false;
    settleAgencyDailyRewardShares(currentUser)
      .then((result) => {
        if (cancelled || result.payoutCount === 0) return;
        const parts: string[] = [];
        if (result.paidCoins > 0) parts.push(`+${result.paidCoins.toLocaleString()} Coins`);
        if (result.paidDiamonds > 0) parts.push(`+${result.paidDiamonds.toLocaleString()} Diamonds`);
        pushToast(
          'Agency Reward Shares Credited',
          `${parts.join(' • ')} from ${result.payoutCount} member reward share${
            result.payoutCount === 1 ? '' : 's'
          }.`,
          'success'
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, currentUser?.accountType, isOffline]);

  // Ledger window re-reads on every transaction, so attach it only while a
  // money view is open instead of for the whole signed-in session.
  useEffect(() => {
    if (!currentUser) return;
    if (
      !['wallet', 'coins-trading', 'salary', 'withdraw', 'reward', 'store', 'honor', 'agency-reward'].includes(
        activeSection
      )
    ) {
      return;
    }
    return subscribeWalletTransactions(currentUser.uid, setTransactions);
  }, [currentUser?.uid, activeSection]);

  // Admin-only directories stay detached until the Admin Panel is opened.
  useEffect(() => {
    if (!currentUser || activeSection !== 'admin-panel') return;
    const isSuperAgentUser = currentUser.accountType === 'SP';
    const unsubPromos =
      isSuperAgentUser || isAdminUser
        ? subscribePromotions((recs) => setPromotions(recs))
        : () => {};
    const unsubReports = subscribeReports(
      currentUser.uid,
      isSuperAgentUser || isAdminUser,
      (reps) => setReports(reps)
    );
    return () => {
      unsubPromos();
      unsubReports();
    };
  }, [currentUser?.uid, currentUser?.accountType, activeSection, isAdminUser]);

  // Platform-wide announcement banner (admin-published)
  useEffect(() => {
    return subscribeActiveAnnouncement(setAnnouncement);
  }, []);

  // Every section opens at the top — otherwise a page opened from a scrolled
  // list (e.g. Profile tiles) lands mid-page and shows its bottom half.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [activeSection]);

  useEffect(() => {
    const target = inspectedUser;
    const me = firebaseUser;
    if (!target || !me || target.uid === me.uid) return;
    if (visitedProfilesRef.current.has(target.uid)) return;
    visitedProfilesRef.current.add(target.uid);
    incrementProfileVisitors(target.uid, me.uid).catch(() => undefined);
  }, [inspectedUser?.uid, firebaseUser?.uid]);

  // Shared profile links (?u=<platformId|username>) resolve once the
  // directory is loaded, then the query param is stripped from the URL.
  useEffect(() => {
    if (deepLinkHandledRef.current || !usersReady) return;
    deepLinkHandledRef.current = true;
    const param = new URLSearchParams(window.location.search).get('u');
    if (!param) return;
    const needle = param.trim().replace(/^@/, '').toLowerCase();
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    const match = users.find(
      (u) =>
        u.platformId.toLowerCase() === needle || u.username.toLowerCase() === needle
    );
    if (match) {
      setInspectedUser(match);
      setActiveSection('profile');
    } else {
      pushToast('Profile not found', `No account matches "${param}".`, 'warning');
    }
  }, [usersReady, users]);

  // Shared live-room links (?room=<roomId>) open the room directly; the room
  // doc subscription loads it even when a followers-only room is not listed.
  useEffect(() => {
    if (roomDeepLinkHandledRef.current) return;
    roomDeepLinkHandledRef.current = true;
    const param = new URLSearchParams(window.location.search).get('room');
    if (!param) return;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    setActiveRoomId(param.trim());
  }, []);

  const handleToggleWallet = () => {
    if (isBdAgent) return;
    if (activeSection === 'wallet') {
      setActiveSection(walletReturnRef.current);
    } else {
      walletReturnRef.current = activeSection;
      setWalletCoinsOnly(false);
      setWalletDiamondsOnly(false);
      setActiveSection('wallet');
    }
  };

  const handleSelectSection = (section: AppSection) => {
    // Full Wallet Center opens only via the Wallet tile; the Profile Coins /
    // Diamonds shortcuts set their own narrow-page flags.
    setWalletCoinsOnly(false);
    setWalletDiamondsOnly(false);
    if (section === 'wallet') {
      handleToggleWallet();
    } else if (section === 'admin-panel') {
      // The Admin Panel is an admin-only area.
      if (!isAdminUser) return;
      if (activeSection !== section) adminReturnRef.current = activeSection;
      setActiveSection(section);
    } else {
      setActiveSection(section);
    }
  };

  const handleCloseAdmin = () => setActiveSection(adminReturnRef.current);

  // 4. Active Live Room details subscription (seats, join requests, messages) + viewer count
  const activeRoomSeatCount = normalizeSeatCount(
    rooms.find((r) => r.roomId === activeRoomId)?.seatCount ??
      activeRoomDoc?.seatCount
  );

  // The room list only carries public rooms, so private (followers-only) rooms
  // are read directly by id to keep host controls and duration accurate.
  useEffect(() => {
    if (!activeRoomId) {
      setActiveRoomDoc(null);
      return;
    }
    return subscribeLiveRoomDoc(activeRoomId, setActiveRoomDoc);
  }, [activeRoomId]);

  useEffect(() => {
    if (!activeRoomId) {
      setActiveSeats([]);
      setActiveJoinRequests([]);
      setActiveComments([]);
      return;
    }

    const unsub = subscribeRoomDetails(
      activeRoomId,
      {
        onSeats: (s) => setActiveSeats(s),
        onJoinRequests: (r) => setActiveJoinRequests(r),
        onMessages: (m) => setActiveComments(m),
      },
      activeRoomSeatCount
    );

    void adjustRoomViewerCountDoc(activeRoomId, 1);

    return () => {
      unsub();
      void adjustRoomViewerCountDoc(activeRoomId, -1);
    };
  }, [activeRoomId, currentUser?.uid, activeRoomSeatCount]);

  // 5. Active Direct Message thread subscription — Supabase
  useEffect(() => {
    if (!activeConversationId || !currentUser) {
      setActiveDirectMessages([]);
      setTypingUid(null);
      return;
    }
    const uid = currentUser.uid;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    void (async () => {
      try {
        const initial = await fetchMessages(activeConversationId, { limit: 50 });
        if (!cancelled) setActiveDirectMessages(initial);
      } catch {
        /* surfaced on send */
      }
      if (cancelled) return;
      unsubs.push(
        subscribeNewMessages(activeConversationId, (msg) => {
          setActiveDirectMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg].slice(-200);
          });
          // Auto-mark read while the thread is open.
          void markConversationAsRead(activeConversationId, uid).catch(
            () => undefined
          );
        })
      );
      unsubs.push(
        subscribeTyping(activeConversationId, uid, (partnerTypingUid) => {
          setTypingUid(partnerTypingUid);
        })
      );
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((unsub) => unsub());
    };
  }, [activeConversationId, currentUser?.uid]);

  // Phase 7: Initialize FCM push notifications and foreground message toasts
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid || location.hostname === 'appassets.androidplatform.net') return;
    void initFCMForUser(uid);
    return onForegroundMessage((payload) => {
      const title = payload.notification?.title;
      const body = payload.notification?.body;
      if (title) {
        pushToast(title, body, 'info');
      }
    });
  }, [currentUser?.uid]);

  // Live duration tick
  useEffect(() => {
    if (!activeRoomId || isOffline) return;
    const timer = window.setInterval(() => {
      setRooms((prev) =>
        prev.map((r) =>
          r.roomId === activeRoomId
            ? { ...r, durationSeconds: r.durationSeconds + 1 }
            : r
        )
      );
      setActiveRoomDoc((prev) =>
        prev && prev.roomId === activeRoomId
          ? { ...prev, durationSeconds: prev.durationSeconds + 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeRoomId, isOffline]);

  // Reward task: accumulate live-watch seconds, flush to Firestore every 30s.
  // The same flush feeds the deposit-tier activity state (activeMs) and, for
  // multi-guest boards, boardSeconds. These are ordinary reward-profile fields:
  // no presence or LiveKit data changes hands.
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!activeRoomId || !uid || isOffline) return;
    const multiGuest = (activeRoomDoc?.seats?.length ?? 0) > 1;
    let pending = 0;
    const flush = () => {
      if (pending <= 0) return;
      const seconds = pending;
      pending = 0;
      // One transaction per flush instead of three racing writes.
      void bumpRewardProgressMany(uid, {
        watchSeconds: seconds,
        activeMs: seconds * 1000,
        ...(multiGuest ? { boardSeconds: seconds } : {}),
      });
    };
    const timer = window.setInterval(() => {
      pending += 1;
      if (pending >= 30) flush();
    }, 1000);
    return () => {
      window.clearInterval(timer);
      flush();
    };
  }, [activeRoomId, activeRoomDoc?.seats?.length, currentUser?.uid, isOffline]);

  // Track the running Multi-Guest session start so "Watch Live" can show the
  // current session length and whether it has reached the 5-minute rule.
  useEffect(() => {
    const key = 'addabuzz_mg_session_start';
    if (!activeRoomId) return;
    if (!window.localStorage.getItem(key)) {
      window.localStorage.setItem(key, String(Date.now()));
    }
    return () => window.localStorage.removeItem(key);
  }, [activeRoomId]);

  // Global keyboard handling: expose the visual viewport inset as a CSS
  // variable and keep the focused input above the on-screen keyboard on every
  // screen (chat, forms, modals), not just the live room.
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const update = () => {
      const inset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      root.style.setProperty('--kb-inset', `${Math.round(inset)}px`);
      root.classList.toggle('kb-open', inset > 120);
    };
    const onFocusIn = (event: FocusEvent) => {
      const el = event.target as HTMLElement | null;
      if (!el) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable) {
        window.setTimeout(() => {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 280);
      }
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, []);

  const [freshTick, setFreshTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setFreshTick((t) => t + 1), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Only rooms with a recent host heartbeat are truly live; stale/abandoned
  // rooms drop off Home instead of accumulating as dead entries. The same
  // rule is shared with the Admin panel (src/lib/roomLiveness.ts).
  const liveRooms = useMemo(
    () => rooms.filter((r) => isRoomLiveNow(r)),
    [rooms, freshTick]
  );

  const activeRoom = useMemo(() => {
    const listed = liveRooms.find((r) => r.roomId === activeRoomId);
    if (listed) return listed;
    return activeRoomDoc && activeRoomDoc.roomId === activeRoomId
      ? activeRoomDoc
      : null;
  }, [liveRooms, activeRoomId, activeRoomDoc]);

  useEffect(() => {
    if (activeRoomDoc?.status === 'ENDED') {
      setActiveRoomId(null);
    }
  }, [activeRoomDoc?.status]);

  const hostingRoomId =
    activeRoom && currentUser && activeRoom.hostUid === currentUser.uid
      ? activeRoom.roomId
      : null;

  useEffect(() => {
    if (!hostingRoomId || isOffline) return;
    const beat = () => heartbeatLiveRoom(hostingRoomId).catch(() => {});
    // Beat immediately (entering / returning to the app) instead of waiting
    // up to 30s, so the room never looks stale right after a resume.
    beat();
    const timer = window.setInterval(beat, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') beat();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [hostingRoomId, isOffline]);

  const unreadMessagesCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations]
  );

  const mergedNotifications = useMemo(() => {
    const dynamic: NotificationItem[] = [];
    if (activeRoom && currentUser && activeRoom.hostUid === currentUser.uid) {
      activeJoinRequests.forEach((req) => {
        dynamic.push({
          id: `notif_req_${req.requestId}`,
          type: 'SEAT_INVITE',
          title: 'Guest seat request',
          body: `${req.displayName} (@${req.username}) requested Seat ${req.preferredSeatNumber ?? 'any'} in ${activeRoom.title}.`,
          timestampLabel: req.createdAtLabel,
          isRead: false,
        });
      });
    }
    promotions.slice(0, 3).forEach((p) => {
      dynamic.push({
        id: `notif_promo_${p.promotionId}`,
        type: 'PROMOTION',
        title: 'Role promotion recorded',
        body: `@${p.targetUsername} promoted to Agent by @${p.actorUsername}.`,
        timestampLabel: p.timestampLabel,
        isRead: true,
      });
    });
    const all = [...dynamic, ...notifications];
    const prefs = userSettings?.notifications;
    if (!prefs) return all;
    const enabled = (item: NotificationItem): boolean => {
      switch (item.type) {
        case 'FOLLOW':
        case 'NEW_FOLLOWER':
          return prefs.newFollowers;
        case 'FRIEND_REQUEST':
          return prefs.friendRequests;
        case 'FRIEND_ACCEPT':
          return prefs.friendAccepts;
        case 'MESSAGE':
          return prefs.messages;
        case 'LIVE_INVITE':
          return prefs.liveInvites;
        case 'GIFT':
          return prefs.gifts;
        case 'PROMOTION':
          return prefs.promotions;
        default:
          return true;
      }
    };
    return all.filter(enabled);
  }, [
    activeRoom,
    currentUser,
    activeJoinRequests,
    promotions,
    notifications,
    userSettings?.notifications,
  ]);

  const unreadNotificationsCount = useMemo(
    () => mergedNotifications.filter((n) => !n.isRead).length,
    [mergedNotifications]
  );

  const requireSignedIn = (): UserProfile | null => {
    if (!currentUser) {
      setAuthOpen(true);
      pushToast('Sign in required', 'Continue with Google to interact.', 'info');
      return null;
    }
    return currentUser;
  };

  const handleToggleFollow = async (targetUid: string) => {
    const me = requireSignedIn();
    if (!me || targetUid === me.uid) return;
    const target = users.find((u) => u.uid === targetUid);
    const currentlyFollowing = followingUids.includes(targetUid);
    try {
      await toggleFollowDoc(me.uid, targetUid, currentlyFollowing);
      if (!currentlyFollowing) {
        void bumpRewardProgress(me.uid, 'followsMade', 1);
      }
      pushToast(
        currentlyFollowing
          ? `Unfollowed ${target?.displayName ?? 'creator'}`
          : `Following ${target?.displayName ?? 'creator'}`,
        undefined,
        currentlyFollowing ? 'info' : 'success'
      );
    } catch (err) {
      pushToast(
        'Follow update failed',
        err instanceof Error ? err.message : 'Unable to update follow status.',
        'error'
      );
    }
  };

  const handleToggleBlock = async (targetUid: string) => {
    const me = requireSignedIn();
    if (!me || targetUid === me.uid) return;
    const target = users.find((u) => u.uid === targetUid);
    const currentlyBlocked = blockedUids.includes(targetUid);
    try {
      await toggleBlockDoc(me.uid, targetUid, currentlyBlocked);
      if (!currentlyBlocked && followingUids.includes(targetUid)) {
        await toggleFollowDoc(me.uid, targetUid, true);
      }
      pushToast(
        currentlyBlocked
          ? `Unblocked @${target?.username ?? 'user'}`
          : `Blocked @${target?.username ?? 'user'}`,
        undefined,
        currentlyBlocked ? 'info' : 'warning'
      );
      setInspectedUser(null);
    } catch (err) {
      pushToast(
        'Block action failed',
        err instanceof Error ? err.message : 'Unable to update block.',
        'error'
      );
    }
  };

  const handleSaveSettings = async (
    next: Pick<UserSettings, 'language' | 'notifications'>
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    await saveUserSettings(me.uid, next);
    setUserSettings({ uid: me.uid, ...next });
  };

  const handleStartLiveRoom = async (
    payload: CreateLiveRoomPayload
  ): Promise<boolean> => {
    const me = requireSignedIn();
    if (!me) return false;
    const existing =
      rooms.find((r) => r.hostUid === me.uid && r.status === 'LIVE') ??
      (activeRoomDoc &&
      activeRoomDoc.hostUid === me.uid &&
      activeRoomDoc.status === 'LIVE'
        ? activeRoomDoc
        : undefined);
    // The listed rooms miss private or heartbeat-stale rooms: query the
    // caller's own LIVE room so Go Live never creates a second one.
    const existingId = existing?.roomId ?? (await findMyLiveRoomDoc(me.uid));
    if (existingId) {
      setGoLiveOpen(false);
      await openRoom(existingId);
      pushToast(
        'You are already live',
        'Reopening your live room instead of creating a second one.',
        'warning'
      );
      return true;
    }
    try {
      const roomId = await createLiveRoomDoc(me, payload);
      setGoLiveOpen(false);
      await openRoom(roomId);
      pushToast('Live room created', payload.title, 'success');
      return true;
    } catch (err) {
      pushToast(
        'Could not create live room',
        err instanceof Error ? err.message : 'Could not save the room. Please try again.',
        'error'
      );
      return false;
    }
  };

  const handleEndRoom = async (roomId: string) => {
    try {
      await endLiveRoomDoc(roomId);
      setActiveRoomId(null);
      pushToast('Live room ended', 'Room and all guest broadcasts have ended.');
    } catch (err) {
      pushToast(
        'End room failed',
        err instanceof Error ? err.message : 'Unable to end room.',
        'error'
      );
      throw err;
    }
  };

  /** Leave the active room: guests also release their stage seat. */
  const handleLeaveRoom = () => {
    const me = currentUser;
    const room = activeRoom;
    if (me && room) {
      const seatPool = activeSeats.length > 0 ? activeSeats : room.seats;
      const mySeat = seatPool.find(
        (s) => s.status === 'OCCUPIED' && s.occupantUid === me.uid
      );
      if (mySeat) {
        void leaveRoomSeatDoc(room.roomId, mySeat.seatNumber).catch(() => undefined);
      }
    }
    setActiveRoomId(null);
  };

  /**
   * Open a live room as the single active room. A user is never in two rooms
   * at once: switching releases the stage seat held in the previous room, and
   * the host of a live room must end it before joining another one.
   */
  const openRoom = async (roomId: string) => {
    const target = roomId.trim();
    if (!target || target === activeRoomId) return;
    const me = currentUser;
    if (me && activeRoom) {
      if (activeRoom.hostUid === me.uid && activeRoom.status === 'LIVE') {
        pushToast(
          'You are still live',
          'End your live room before joining another one.',
          'warning'
        );
        return;
      }
      const seatPool = activeSeats.length > 0 ? activeSeats : activeRoom.seats;
      const mySeat = seatPool.find(
        (s) => s.status === 'OCCUPIED' && s.occupantUid === me.uid
      );
      if (mySeat) {
        await leaveRoomSeatDoc(activeRoom.roomId, mySeat.seatNumber).catch(() => undefined);
      }
    }
    setActiveRoomId(target);
  };

  /** Guest changes seats: release the old seat, then take the chosen one. */
  const handleMoveSeat = async (
    roomId: string,
    fromSeatNumber: number,
    toSeatNumber: number
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await leaveRoomSeatDoc(roomId, fromSeatNumber);
      const result = await requestRoomSeatDoc(roomId, me, toSeatNumber, {
        isAdmin: isAdminUser,
      });
      if (result === 'joined') {
        pushToast('Seat changed', `You are now on Seat ${toSeatNumber}.`);
      } else {
        pushToast(
          'Move request sent',
          `Seat ${toSeatNumber} needs host approval.`
        );
      }
    } catch (err) {
      // The target seat was taken (or locked) — try to reclaim the old seat.
      try {
        const back = await requestRoomSeatDoc(roomId, me, fromSeatNumber, {
          isAdmin: isAdminUser,
        });
        pushToast(
          'Could not move',
          back === 'joined'
            ? `Seat ${toSeatNumber} was taken. You stayed on Seat ${fromSeatNumber}.`
            : 'Move failed. A request was sent for your old seat.',
          'warning'
        );
      } catch {
        pushToast(
          'Move failed',
          err instanceof Error ? err.message : 'Please try again.',
          'error'
        );
      }
    }
  };

  /** Guest leaves their own seat (stays in the room as a viewer). */
  const handleLeaveOwnSeat = async (roomId: string, seatNumber: number) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await leaveRoomSeatDoc(roomId, seatNumber);
      pushToast('Left the stage', `Seat ${seatNumber} is free now.`);
    } catch (err) {
      pushToast(
        'Could not leave',
        err instanceof Error ? err.message : 'Please try again.',
        'error'
      );
    }
  };

  const handleSendRoomComment = async (roomId: string, text: string) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      assertCleanText(text);
      await postRoomMessageDoc(roomId, me, text, {
        kind: 'chat',
        level: computeLevel(effectiveGiftedCoins(me, me.uid, transactions)).level,
      });
    } catch (err) {
      pushToast(
        'Comment failed',
        err instanceof Error ? err.message : 'Unable to post message.',
        'error'
      );
    }
  };

  const resolveGiftRecipient = (
    me: UserProfile,
    roomId: string,
    recipientUid?: string
  ) => {
    const room =
      liveRooms.find((r) => r.roomId === roomId) ??
      (activeRoomDoc?.roomId === roomId ? activeRoomDoc : null);
    if (!room) {
      pushToast('Gift failed', 'This room is no longer available.', 'warning');
      return null;
    }

    const targetUid =
      recipientUid && recipientUid !== room.hostUid ? recipientUid : room.hostUid;
    if (targetUid === me.uid) {
      pushToast(
        'Cannot Gift Yourself',
        'You cannot send a gift to yourself in your own live room.',
        'warning'
      );
      return null;
    }

    const seatPool = activeSeats.length > 0 ? activeSeats : room.seats;
    const seat = seatPool.find(
      (s) => s.status === 'OCCUPIED' && s.occupantUid === targetUid
    );
    const profile = users.find((u) => u.uid === targetUid);
    // Stage gifts need the target on the host/guest seats. The host of the
    // room may also gift a connected viewer in a solo (video) room.
    if (targetUid !== room.hostUid && !seat && !profile && room.hostUid !== me.uid) {
      pushToast('Gift failed', 'That guest is no longer on stage.', 'warning');
      return null;
    }

    const host = users.find((u) => u.uid === room.hostUid);
    return {
      recipient: {
        uid: targetUid,
        username:
          profile?.username ??
          seat?.occupantUsername ??
          (targetUid === room.hostUid ? host?.username : undefined) ??
          'user',
        displayName:
          profile?.displayName ??
          seat?.occupantName ??
          (targetUid === room.hostUid ? host?.displayName : undefined) ??
          'Guest',
      },
    };
  };

  const handleSendGift = async (
    roomId: string,
    gift: GiftCatalogItem,
    recipientUids: string[]
  ): Promise<number> => {
    const me = requireSignedIn();
    if (!me) return 0;
    const targets = Array.from(new Set(recipientUids.filter(Boolean)));
    if (targets.length === 0) return 0;

    let sent = 0;
    let stopped = false;
    for (const recipientUid of targets) {
      const resolved = resolveGiftRecipient(me, roomId, recipientUid);
      if (!resolved) {
        stopped = true;
        break;
      }
      const { recipient } = resolved;
      try {
        const result = await sendVirtualGiftTransaction(
          { type: 'ROOM', id: roomId },
          me,
          recipient,
          gift
        );
        void bumpRewardProgress(me.uid, 'giftsSent', 1);
        // Level is driven by cumulative coins gifted: re-check immediately.
        if (gift.currency === 'COIN') recordGiftedCoins(me.uid, gift.price);
        sent += 1;
        if (targets.length === 1) {
          pushToast(
            `Sent ${gift.name}`,
            `Gift delivered to @${recipient.username} (+${result.recipientDiamonds.toLocaleString()} Diamonds, -${gift.price} ${
              gift.currency === 'COIN' ? 'Coins' : 'Diamonds'
            }).`,
            'success'
          );
        }
      } catch (err) {
        stopped = true;
        pushToast(
          'Gift failed',
          err instanceof Error ? err.message : 'Unable to process gift.',
          'warning'
        );
        break;
      }
    }

    if (targets.length > 1 && sent > 0) {
      pushToast(
        stopped ? 'Gift partially sent' : `Sent ${gift.name}`,
        `${sent} recipient${sent === 1 ? '' : 's'} received it · -${(gift.price * sent).toLocaleString()} ${
          gift.currency === 'COIN' ? 'Coins' : 'Diamonds'
        }.`,
        stopped ? 'warning' : 'success'
      );
    }
    return sent;
  };

  const handleSendLuckyGift = async (
    roomId: string,
    box: LuckyGiftBox,
    roll: LuckyRoll,
    recipientUid?: string
  ): Promise<number | null> => {
    const me = requireSignedIn();
    if (!me) return null;
    const resolved = resolveGiftRecipient(me, roomId, recipientUid);
    if (!resolved) return null;

    try {
      const result = await sendLuckyGiftTransaction(
        { type: 'ROOM', id: roomId },
        me,
        resolved.recipient,
        box,
        roll
      );
      void bumpRewardProgress(me.uid, 'giftsSent', 1);
      // Level is driven by cumulative coins gifted: re-check immediately.
      recordGiftedCoins(me.uid, box.price);
      return result.recipientDiamonds;
    } catch (err) {
      pushToast(
        'Lucky open failed',
        err instanceof Error ? err.message : 'Unable to process lucky gift.',
        'warning'
      );
      return null;
    }
  };

  const handleTransferCoins = async (recipient: UserProfile, amount: number) => {
    const me = requireSignedIn();
    if (!me) return;
    await transferCoins(me, recipient, amount, { isAdmin: isAdminUser });
    pushToast(
      'Coins transferred',
      `Sent ${amount.toLocaleString()} coins to @${recipient.username}.`,
      'success'
    );
  };

  const handleRequestSeat = async (roomId: string, seatNumber: number) => {
    const me = requireSignedIn();
    if (!me) return;
    // One stage at a time: a member who hosts a LIVE room elsewhere cannot
    // take a guest seat in another room (they must end their own first).
    const hostedRoomId = await findMyLiveRoomDoc(me.uid);
    if (hostedRoomId && hostedRoomId !== roomId) {
      pushToast(
        'You are live in another room',
        'End your live room before taking a seat here.',
        'warning'
      );
      return;
    }
    try {
      const result = await requestRoomSeatDoc(roomId, me, seatNumber, {
        isAdmin: isAdminUser,
      });
      if (result === 'joined') {
        pushToast(`You joined Seat ${seatNumber}`, 'Your camera and mic are ready to publish.', 'success');
      } else {
        pushToast(
          `Seat ${seatNumber} requested`,
          'Host can approve from Guests & Requests.',
          'info'
        );
      }
    } catch (err) {
      pushToast(
        'Seat request failed',
        err instanceof Error ? err.message : 'Unable to request seat.',
        'warning'
      );
    }
  };

  const handleApproveJoinRequest = async (
    roomId: string,
    request: JoinRequest
  ) => {
    if (!currentUser) return;
    if (request.uid === currentUser.uid) {
      pushToast(
        'Not allowed',
        'You cannot approve your own seat request.',
        'warning'
      );
      return;
    }
    try {
      const assignedSeat = await approveJoinRequestDoc(roomId, request, {
        uid: currentUser.uid,
        isAdmin: isAdminUser,
      });
      pushToast(
        `Approved @${request.username}`,
        `Assigned Seat ${assignedSeat} transactionally.`,
        'success'
      );
    } catch (err) {
      pushToast(
        'Seat assignment failed',
        err instanceof Error ? err.message : 'Unable to approve request.',
        'warning'
      );
    }
  };

  const handleRejectJoinRequest = async (
    roomId: string,
    request: JoinRequest
  ) => {
    if (!currentUser) return;
    try {
      await rejectJoinRequestDoc(roomId, request, {
        uid: currentUser.uid,
        isAdmin: isAdminUser,
      });
      pushToast('Join request declined');
    } catch (err) {
      pushToast(
        'Decline failed',
        err instanceof Error ? err.message : 'Unable to decline request.',
        'error'
      );
    }
  };

  const handleToggleSeatLock = async (roomId: string, seat: GuestSeat) => {
    if (seat.status === 'REQUESTED') return;
    const locked = seat.isLocked === true || seat.status === 'LOCKED';
    try {
      await updateSeatStateDoc(
        roomId,
        seat.seatNumber,
        locked
          ? {
              isLocked: false,
              ...(seat.status === 'LOCKED' ? { status: 'AVAILABLE' as const } : {}),
            }
          : {
              isLocked: true,
              ...(seat.status === 'AVAILABLE' ? { status: 'LOCKED' as const } : {}),
            }
      );
    } catch (err) {
      pushToast(
        'Seat lock update failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleToggleMuteGuest = async (roomId: string, seat: GuestSeat) => {
    try {
      await updateSeatStateDoc(roomId, seat.seatNumber, {
        isMuted: !seat.isMuted,
      });
    } catch (err) {
      pushToast(
        'Mute update failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleRemoveGuest = async (roomId: string, seatNumber: number) => {
    const seat = activeSeats.find((s) => s.seatNumber === seatNumber);
    const locked = seat?.isLocked === true || seat?.status === 'LOCKED';
    const occupantUid = seat?.occupantUid ?? '';
    try {
      await updateSeatStateDoc(roomId, seatNumber, {
        status: locked ? 'LOCKED' : 'AVAILABLE',
        isLocked: Boolean(locked),
        occupantUid: '',
        occupantName: '',
        occupantUsername: '',
        occupantAvatarColor: '#6366F1',
        isMuted: false,
        isSpeaking: false,
      });
      // Force the guest to leave the room entirely, not just the stage seat.
      if (occupantUid) {
        await removeRoomViewerDoc(roomId, occupantUid).catch(() => undefined);
      }
      pushToast(
        'Guest made to leave',
        occupantUid
          ? `Seat ${seatNumber} is free and the guest left the room.`
          : `Guest removed from Seat ${seatNumber}.`
      );
    } catch (err) {
      pushToast(
        'Remove guest failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleKickViewer = async (roomId: string, viewerUid: string) => {
    try {
      await removeRoomViewerDoc(roomId, viewerUid);
      const target = users.find((u) => u.uid === viewerUid);
      pushToast(
        'Viewer removed',
        target ? `@${target.username} was disconnected from the room.` : 'Viewer disconnected.'
      );
    } catch (err) {
      pushToast(
        'Remove viewer failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleDeleteRoomComment = async (roomId: string, comment: RoomComment) => {
    try {
      await deleteRoomMessageDoc(roomId, comment.id);
      pushToast('Message deleted');
    } catch (err) {
      pushToast(
        'Delete failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleUpdateRoomSettings = async (
    roomId: string,
    updates: Parameters<typeof updateRoomSettingsDoc>[2]
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    await updateRoomSettingsDoc(roomId, me, updates);
  };

  const handleAddRoomModerator = async (roomId: string, targetUid: string) => {
    const me = requireSignedIn();
    if (!me) return;
    const target = users.find((u) => u.uid === targetUid);
    if (!target) {
      pushToast('Moderator update failed', 'User not found.', 'error');
      return;
    }
    try {
      await addRoomModeratorDoc(roomId, me, target);
      pushToast(`@${target.username} is now a moderator`, 'They can manage seats and chat.', 'success');
    } catch (err) {
      pushToast(
        'Moderator update failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleRemoveRoomModerator = async (roomId: string, targetUid: string) => {
    const target = users.find((u) => u.uid === targetUid);
    try {
      await removeRoomModeratorDoc(roomId, targetUid);
      pushToast(
        'Moderator removed',
        target ? `@${target.username} lost moderator access.` : undefined
      );
    } catch (err) {
      pushToast(
        'Moderator update failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleInviteRoomViewer = async (targetUid: string) => {
    const me = currentUser;
    if (!me) return;
    const room = activeRoom;
    if (!room) return;
    try {
      await sendLiveInviteDoc(targetUid, room, me);
      const target = users.find((u) => u.uid === targetUid);
      pushToast(
        'Invitation sent',
        target ? `@${target.username} was invited to this room.` : undefined,
        'success'
      );
    } catch (err) {
      pushToast(
        'Invite failed',
        err instanceof Error ? err.message : 'Unable to send invite.',
        'error'
      );
    }
  };

  const handleReportRoomUser = (targetUid: string) => {
    if (!requireSignedIn()) return;
    const target = users.find((u) => u.uid === targetUid);
    setReportTarget({
      type: 'USER',
      id: targetUid,
      label: target ? `${target.displayName} (@${target.username})` : 'Room participant',
    });
  };

  const handlePromoteUser = async (
    target: UserProfile,
    afterType: 'USER' | 'AGENT' | 'SP'
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    const check = canActorTransitionRole({
      isBdAgent: isBdAgentProfile(me),
      actorAccountType: me.accountType,
      actorUid: me.uid,
      targetUid: target.uid,
      targetAccountType: target.accountType,
      afterType,
    });
    if (!check.ok) {
      pushToast(
        'Action rejected',
        'reason' in check ? check.reason : 'Authorization failed.',
        'error'
      );
      return;
    }
    try {
      const result = await promoteUserDoc(me, target, afterType);
      const roleLabel = afterType === 'SP' ? 'SP' : afterType === 'AGENT' ? 'Agent' : 'User';
      const verb = check.action === 'DEMOTE' ? 'Demoted' : 'Promoted';
      pushToast(
        `${verb} @${target.username} to ${roleLabel}`,
        result.agentId
          ? `Agent ID ${result.agentId} allocated. Original ID saved for demote.`
          : 'Immutable audit record saved.',
        'success'
      );
    } catch (err) {
      pushToast(
        'Action rejected',
        err instanceof Error ? err.message : 'Authorization failed.',
        'error'
      );
    }
  };

  const handleStartDirectMessage = async (targetUser: UserProfile) => {
    const me = requireSignedIn();
    if (!me || targetUser.uid === me.uid) return;
    try {
      // Supabase DM: unique pair, TEXT Firebase UIDs.
      const conv = await getOrCreateConversation(me.uid, targetUser.uid);
      // Re-opening a chat the user previously deleted for themselves must
      // bring it back into their inbox.
      void setConversationPrefDoc(conv.conversationId, me.uid, {
        hidden: false,
        archived: false,
      }).catch(() => undefined);
      setActiveConversationId(conv.conversationId);
      setInspectedUser(null);
      setActiveRoomId(null);
      setActiveSection('messages');
    } catch (err) {
      pushToast(
        'Conversation failed',
        err instanceof Error ? err.message : 'Unable to open conversation.',
        'error'
      );
    }
  };

  const handleSendDirectMessage = async (
    conversationId: string,
    partnerUid: string,
    payload: ChatSendPayload
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    if (blockedUids.includes(partnerUid)) {
      pushToast('Message blocked', 'Unblock this user to send messages.', 'warning');
      return;
    }
    const messageType =
      payload.kind === 'IMAGE'
        ? 'image'
        : payload.kind === 'VOICE'
          ? 'voice'
          : payload.kind === 'FILE'
            ? 'file'
            : 'text';
    await sendMessage({
      conversationId,
      receiverId: partnerUid,
      senderId: me.uid,
      content: payload.text,
      messageType,
      mediaUrl: payload.mediaUrl,
    });
  };

  const handleSendFriendRequest = async (targetUid: string) => {
    const me = requireSignedIn();
    if (!me || targetUid === me.uid) return;
    const target = users.find((u) => u.uid === targetUid);
    try {
      const outcome = await sendFriendRequestDoc(me, targetUid);
      if (outcome === 'ACCEPTED') {
        pushToast(
          'Friend added',
          `${target?.displayName ?? 'Creator'} had already sent you a request.`,
          'success'
        );
      } else {
        pushToast(
          'Friend request sent',
          `${target?.displayName ?? 'Creator'} will see your request.`,
          'success'
        );
      }
    } catch (err) {
      pushToast(
        'Friend request failed',
        err instanceof Error
          ? err.message
          : 'Enable the friendRequests rules to use friend requests.',
        'error'
      );
    }
  };

  const handleAcceptFriendRequest = async (request: FriendRequest) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await acceptFriendRequestDoc(request, me);
      pushToast(
        'Friend request accepted',
        `You and @${request.fromUsername} are now friends.`,
        'success'
      );
    } catch (err) {
      pushToast(
        'Accept failed',
        err instanceof Error ? err.message : 'Unable to accept the request.',
        'error'
      );
    }
  };

  const handleDeclineFriendRequest = async (request: FriendRequest) => {
    try {
      await declineFriendRequestDoc(request.requestId);
      pushToast('Request removed', undefined, 'info');
    } catch (err) {
      pushToast(
        'Request failed',
        err instanceof Error ? err.message : 'Unable to remove the request.',
        'error'
      );
    }
  };

  const handleInviteToLive = async (targetUid: string) => {
    const me = requireSignedIn();
    if (!me) return;
    const hostRoom = liveRooms.find((r) => r.hostUid === me.uid);
    if (!hostRoom) {
      pushToast('No live room', 'Start a live room before inviting friends.', 'warning');
      return;
    }
    const target = users.find((u) => u.uid === targetUid);
    try {
      await sendLiveInviteDoc(targetUid, hostRoom, me);
      pushToast(
        'Live invite sent',
        `${target?.displayName ?? 'Friend'} was invited to "${hostRoom.title}".`,
        'success'
      );
    } catch (err) {
      pushToast(
        'Invite failed',
        err instanceof Error
          ? err.message
          : 'Live invites need the notifications rules deployed.',
        'error'
      );
    }
  };

  const handleConversationPref = async (
    conversationId: string,
    patch: Partial<
      Pick<ConversationPrefs, 'pinned' | 'muted' | 'archived' | 'hidden' | 'clearedAtMs'>
    >
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    await setConversationPrefDoc(conversationId, me.uid, patch);
  };

  const handleMarkConversationRead = (conversationId: string) => {
    const me = currentUser;
    if (!me) return;
    void markConversationAsRead(conversationId, me.uid).catch(() => undefined);
  };

  const handleDeleteDirectMessage = async (
    conversationId: string,
    messageId: string
  ) => {
    try {
      await deleteMessage(messageId);
      setActiveDirectMessages((prev) =>
        prev.filter((m) => m.id !== messageId)
      );
    } catch (err) {
      throw new Error(
        err instanceof Error ? err.message : 'Message delete failed.'
      );
    }
    pushToast('Message deleted', undefined, 'info');
  };

  const handleUploadChatMedia = async (conversationId: string, file: File) => {
    const me = currentUser;
    if (!me) throw new Error('Sign in required.');
    return uploadChatMedia(conversationId, me.uid, file);
  };

  const handleDirectTyping = (conversationId: string, isTyping: boolean) => {
    const me = currentUser;
    if (!me) return;
    if (isTyping) sendTyping(conversationId, me.uid);
  };

  const handleSendDirectGift = async (
    conversationId: string,
    partnerUid: string,
    gift: GiftCatalogItem
  ) => {
    const me = requireSignedIn();
    if (!me) return;
    // The partner may not be in the loaded directory slice; resolve the
    // profile by uid so a gift is never blocked just because only the User ID
    // is known locally.
    let partner = users.find((u) => u.uid === partnerUid);
    if (!partner) {
      const resolved = await fetchUserProfile(partnerUid);
      if (resolved) partner = resolved;
    }
    if (!partner) {
      pushToast('Gift failed', 'This person is no longer available.', 'warning');
      return;
    }
    if (partnerUid === me.uid) {
      pushToast('Cannot Gift Yourself', 'Pick another person to send a gift.', 'warning');
      return;
    }
    try {
      const result = await sendVirtualGiftTransaction(
        { type: 'CONVERSATION', id: conversationId },
        me,
        {
          uid: partner.uid,
          username: partner.username,
          displayName: partner.displayName,
        },
        gift
      );
      void bumpRewardProgress(me.uid, 'giftsSent', 1);

      // The wallet has settled. The chat notice is posted through the DM API
      // (DM threads live in Supabase now), so a failed notice is reported but
      // never rolls the gift back.
      let noticeFailed = false;
      try {
        await sendMessage({
          conversationId,
          receiverId: partner.uid,
          senderId: me.uid,
          content: result.announcement.text,
          messageType: 'gift',
          gift: {
            giftId: result.announcement.giftId,
            giftName: result.announcement.giftName,
            giftCurrency: result.announcement.giftCurrency,
            giftAmount: result.announcement.giftAmount,
            giftRecipientUid: result.announcement.giftRecipientUid,
            giftRecipientName: result.announcement.giftRecipientName,
            giftRecipientDiamonds: result.announcement.giftRecipientDiamonds,
          },
        });
      } catch (noticeError) {
        noticeFailed = true;
        console.warn('Gift settled, but the DM gift notice could not be posted:', noticeError);
      }

      pushToast(
        noticeFailed ? `Sent ${gift.name} (notice pending)` : `Sent ${gift.name}`,
        noticeFailed
          ? `Gift delivered to @${partner.username}, but the chat notice could not be posted.`
          : `Gift delivered to @${partner.username} (+${result.recipientDiamonds.toLocaleString()} Diamonds).`,
        noticeFailed ? 'warning' : 'success'
      );
    } catch (err) {
      pushToast(
        'Gift failed',
        err instanceof Error ? err.message : 'Unable to send gift in this chat.',
        'warning'
      );
    }
  };

  const handleSubmitReport = async (reason: string) => {
    const me = requireSignedIn();
    if (!me || !reportTarget) return;
    try {
      await submitReportDoc({
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        targetLabel: reportTarget.label,
        reason,
        reporter: me,
      });
      setReportTarget(null);
      pushToast(
        'Safety report saved',
        'Queued for moderation review.',
        'success'
      );
    } catch (err) {
      pushToast(
        'Report failed',
        err instanceof Error ? err.message : 'Unable to submit report.',
        'error'
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08090E] text-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
          <span>Connecting to AddaBuzz Live...</span>
        </div>
      </div>
    );
  }

  // Signed in but profile not loaded yet (e.g. server quota pause): never
  // bounce the user back to the sign-in form — hold a restore screen instead.
  if (!currentUser && firebaseUser && !needsOnboarding && isEmailVerified) {
    return (
      <div className="min-h-screen bg-[#08090E] text-[#F4F6FB] flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm rounded-2xl border border-slate-700/60 bg-[#0D1017] p-6 text-center space-y-4">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400 mx-auto" />
          <div className="text-sm font-semibold">Restoring your profile…</div>
          <p className="text-xs text-slate-400">
            {syncStatus.paused
              ? 'Retrying automatically — you stay signed in.'
              : 'Loading your account details.'}
          </p>
          <button
            type="button"
            onClick={() => {
              void syncSignedInProfile(firebaseUser).catch(() => undefined);
            }}
            className="px-4 py-2 rounded-xl bg-sky-500 text-black text-xs font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry now</span>
          </button>
        </div>
      </div>
    );
  }

  // Auth gate: nothing in the app is accessible until sign-in + onboarding complete
  // (In dev or preview, allow entering as a tester to test games and UI)
  if (!currentUser) {
    const isLocalDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    return (
      <div className="min-h-screen bg-[#08090E] text-[#F4F6FB] flex flex-col items-center justify-center px-4 py-8">
        <SignInView
          currentUser={null}
          userEmail={firebaseUser?.email}
          needsEmailVerification={needsEmailVerification}
          needsOnboarding={needsOnboarding}
          defaultDisplayName={firebaseUser?.displayName ?? ''}
          showBackToDiscover={false}
          onBackToDiscover={() => {}}
          onGoogleSignIn={async () => {
            await signInWithGooglePopup();
          }}
          onEmailSignIn={async (email, password) => {
            await signInWithEmailPassword(email, password);
          }}
          onEmailRegister={async (email, password, name) => {
            await registerWithEmailPassword(email, password, name);
          }}
          onSendPasswordReset={sendPasswordReset}
          onResendVerification={resendVerificationEmail}
          onRefreshVerification={handleRefreshVerification}
          onCompleteOnboarding={async (payload) => {
            const activeAuthUser = auth.currentUser ?? firebaseUser;
            if (!activeAuthUser) return;
            const created = await completeUserOnboarding(activeAuthUser, payload);
            setCurrentUser(created);
            setNeedsOnboarding(false);
            pushToast(
              'Account created!',
              `@${created.username} (${created.accountType})`,
              'success'
            );
          }}
          onSignOut={async () => {
            await signOutFirebase();
            pushToast('Signed out');
          }}
          onOpenAdminPanel={() => setActiveSection('admin-panel')}
        />
        {isLocalDev && (
          <div className="mt-4">
            <button
              type="button"
              id="dev-guest-login-btn"
              onClick={() => {
                setCurrentUser({
                  uid: 'dev-player-test',
                  platformId: 'AB-999999',
                  username: 'tester',
                  displayName: 'Test Player',
                  bio: 'Testing games',
                  country: 'Bangladesh',
                  gender: 'Male',
                  accountType: 'USER',
                  avatarColor: '#F59E0B',
                  coverGradient: 'linear-gradient(135deg, #701518 0%, #1e0505 100%)',
                  followersCount: 12,
                  followingCount: 5,
                  visitorsCount: 42,
                  isOnline: true,
                  showPresence: true,
                  lastActiveLabel: 'Active now',
                });
                setCoinBalance(2000);
                setDiamondBalance(500);
                setTradingCoinBalance(0);
              }}
              className="text-xs text-amber-400/80 hover:text-amber-300 underline underline-offset-4"
            >
              Continue as Local Test Player (Dev Mode)
            </button>
          </div>
        )}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Fullscreen Live Room View
  if (activeRoom) {
    const host = users.find((u) => u.uid === activeRoom.hostUid) ??
      (currentUser?.uid === activeRoom.hostUid ? currentUser : undefined) ?? {
        uid: activeRoom.hostUid,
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
      };

    return (
      <>
        {isOffline && (
          <div className="bg-amber-950/90 border-b border-amber-500/40 px-4 py-2.5 text-xs text-amber-100 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Connection lost — AddaBuzz Live requires an active internet connection. Room actions paused until reconnected.
              </span>
            </span>
            {offlineSimulated && (
              <button
                type="button"
                onClick={() => setOfflineSimulated(false)}
                className="px-3 py-1 rounded-lg bg-amber-500 text-black font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnect</span>
              </button>
            )}
          </div>
        )}

        <LiveRoomView
          room={activeRoom}
          seats={activeSeats.length > 0 ? activeSeats : activeRoom.seats}
          joinRequests={activeJoinRequests}
          comments={activeComments}
          host={host}
          users={users}
          currentUser={currentUser}
          isAdminUser={isAdminUser}
          gifts={GIFT_CATALOG}
          coinBalance={coinBalance}
          isFollowingHost={followingUids.includes(host.uid)}
          isOfflineSimulated={isOffline}
          blockedUids={blockedUids}
          followingUids={followingUids}
          onLeaveRoom={handleLeaveRoom}
          onEndRoom={handleEndRoom}
          onToggleFollow={handleToggleFollow}
          onSendComment={handleSendRoomComment}
          onSendGift={handleSendGift}
          onSendLuckyGift={handleSendLuckyGift}
          pushToast={pushToast}
          onRequestSeat={handleRequestSeat}
          onApproveJoinRequest={handleApproveJoinRequest}
          onRejectJoinRequest={handleRejectJoinRequest}
          onToggleSeatLock={handleToggleSeatLock}
          onToggleMuteGuest={handleToggleMuteGuest}
          onRemoveGuest={handleRemoveGuest}
          onMoveSeat={handleMoveSeat}
          onLeaveSeat={handleLeaveOwnSeat}
          onKickViewer={handleKickViewer}
          onDeleteComment={handleDeleteRoomComment}
          onAddModerator={handleAddRoomModerator}
          onRemoveModerator={handleRemoveRoomModerator}
          onUpdateRoomSettings={handleUpdateRoomSettings}
          onInviteViewer={handleInviteRoomViewer}
          onReportUser={handleReportRoomUser}
          onToggleBlock={handleToggleBlock}
          onOpenProfile={(u) => setInspectedUser(u)}
          onOpenAuth={() => setAuthOpen(true)}
          myLevel={
            currentUser
              ? computeLevel(effectiveGiftedCoins(currentUser, currentUser.uid, transactions)).level
              : undefined
          }
        />

        <AuthModal
          open={authOpen}
          needsEmailVerification={needsEmailVerification}
          needsOnboarding={needsOnboarding}
          defaultDisplayName={firebaseUser?.displayName ?? ''}
          userEmail={firebaseUser?.email}
          onClose={() => setAuthOpen(false)}
          onGoogleSignIn={async () => {
            await signInWithGooglePopup();
            setAuthOpen(false);
          }}
          onEmailSignIn={async (email, password) => {
            await signInWithEmailPassword(email, password);
            setAuthOpen(false);
          }}
          onEmailRegister={async (email, password, name) => {
            await registerWithEmailPassword(email, password, name);
          }}
          onResendVerification={resendVerificationEmail}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={async () => {
            await signOutFirebase();
            setAuthOpen(false);
            pushToast('Signed out');
          }}
          onCompleteOnboarding={async (payload) => {
            const activeAuthUser = auth.currentUser ?? firebaseUser;
            if (!activeAuthUser) return;
            const created = await completeUserOnboarding(activeAuthUser, payload);
            setCurrentUser(created);
            setNeedsOnboarding(false);
            pushToast('Welcome to AddaBuzz Live!', `@${created.username} created.`, 'success');
          }}
        />

        <UserProfileModal
          user={inspectedUser}
          isFollowing={
            inspectedUser ? followingUids.includes(inspectedUser.uid) : false
          }
          isBlocked={
            inspectedUser ? blockedUids.includes(inspectedUser.uid) : false
          }
          onClose={() => setInspectedUser(null)}
          onToggleFollow={handleToggleFollow}
          onStartMessage={handleStartDirectMessage}
          onToggleBlock={handleToggleBlock}
          onReportUser={(u) => {
            if (!requireSignedIn()) return;
            setInspectedUser(null);
            setReportTarget({
              type: 'USER',
              id: u.uid,
              label: `${u.displayName} (@${u.username})`,
            });
          }}
        />

        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitReport={handleSubmitReport}
        />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="app-ambient min-h-screen bg-[#08090E] text-[#F4F6FB] flex flex-col">
      {isOffline && (
        <div className="bg-gradient-to-r from-amber-950/95 via-amber-950/90 to-amber-900/80 backdrop-blur-md border-b border-amber-500/30 px-4 py-2.5 text-xs text-amber-100 flex items-center justify-between gap-3 shadow-[0_10px_30px_-24px_rgba(245,158,11,0.9)]">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              You are offline. AddaBuzz Live is an online-first platform — server actions, live streaming, and chat are paused until connectivity returns.
            </span>
          </span>
          {offlineSimulated && (
            <button
              type="button"
              onClick={() => setOfflineSimulated(false)}
              className="px-3 py-1 rounded-lg bg-amber-500 text-black font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reconnect</span>
            </button>
          )}
        </div>
      )}

      {announcement && announcement.announcementId !== dismissedAnnouncementId && (
        <div className="bg-gradient-to-r from-violet-950/95 via-violet-950/85 to-fuchsia-950/80 backdrop-blur-md border-b border-violet-500/30 px-4 py-2.5 text-xs text-violet-100 flex items-center justify-between gap-3 shadow-[0_10px_30px_-24px_rgba(139,92,246,0.9)]">
          <span className="inline-flex items-center gap-2 min-w-0">
            <Megaphone className="w-4 h-4 text-violet-300 shrink-0" />
            <span className="truncate">
              <strong className="font-semibold">{announcement.title}</strong>
              {' — '}
              {announcement.message}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setDismissedAnnouncementId(announcement.announcementId)}
            aria-label="Dismiss announcement"
            className="p-1 rounded-lg hover:bg-white/10 text-violet-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSection === 'admin-panel' && isAdminUser ? (
        <AdminPanelView
          currentUser={currentUser}
          rooms={rooms}
          reports={reports}
          promotions={promotions}
          onOpenUserProfile={(u) => setInspectedUser(u)}
          onWatchRoom={(roomId) => void openRoom(roomId)}
          onResolveReport={async (reportId) => {
            await resolveReportDoc(reportId);
          }}
          onToast={pushToast}
          onClose={handleCloseAdmin}
          isOffline={isOffline}
        />
      ) : (
      <>
      {activeSection !== 'discover' && (
        <MobileTopBar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onToggleWallet={handleToggleWallet}
          onOpenGoLive={() => {
            if (requireSignedIn()) setGoLiveOpen(true);
          }}
          onOpenNotifications={() => setNotificationsOpen(true)}
          unreadNotificationsCount={unreadNotificationsCount}
          unreadMessagesCount={unreadMessagesCount}
          isOfflineSimulated={isOffline}
          isSignedIn={Boolean(currentUser)}
          hideWallet={isBdAgent}
        />
      )}

      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          onOpenGoLive={() => {
            if (requireSignedIn()) setGoLiveOpen(true);
          }}
          onOpenAuth={() => setActiveSection('signin')}
          onSignOut={async () => {
            await signOutFirebase();
            pushToast('Signed out');
          }}
          currentUser={currentUser}
          unreadMessagesCount={unreadMessagesCount}
          isOffline={isOffline}
          hideWallet={isBdAgent}
          isAdminUser={isAdminUser && !isBdAgent}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10">
          <ErrorBoundary>
          <div key={activeSection} className="page-enter">
          {activeSection === 'discover' && (
            <DiscoverView
              rooms={liveRooms}
              users={users}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              selectedMode={selectedMode}
              onSelectMode={setSelectedMode}
              blockedUids={blockedUids}
              onJoinRoom={(r) => void openRoom(r.roomId)}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenGoLive={() => {
                if (requireSignedIn()) setGoLiveOpen(true);
              }}
              onOpenGames={() => setActiveSection('games')}
              onOpenReward={() => setActiveSection('reward')}
              onOpenStore={() => setActiveSection('store')}
              unreadNotificationsCount={unreadNotificationsCount}
            />
          )}

          {activeSection === 'following' && (
            <FriendsView
              rooms={liveRooms}
              users={users}
              currentUser={currentUser}
              followingUids={followingUids}
              followerUids={followerUids}
              blockedUids={blockedUids}
              friendRequests={friendRequests}
              presence={presence}
              usersReady={usersReady}
              loadError={usersError}
              canInviteToLive={Boolean(
                currentUser && liveRooms.some((r) => r.hostUid === currentUser.uid)
              )}
              onOpenAuth={() => setActiveSection('signin')}
              onToggleFollow={handleToggleFollow}
              onToggleBlock={handleToggleBlock}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onDeclineFriendRequest={handleDeclineFriendRequest}
              onInviteToLive={handleInviteToLive}
              onStartDirectMessage={handleStartDirectMessage}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onJoinRoom={(r) => void openRoom(r.roomId)}
            />
          )}

          {activeSection === 'messages' && (
            <MessagesView
              conversations={conversations}
              activeMessages={activeDirectMessages}
              users={users}
              currentUser={currentUser}
              blockedUids={blockedUids}
              activeConversationId={activeConversationId}
              onSelectConversation={setActiveConversationId}
              onSendMessage={handleSendDirectMessage}
              gifts={GIFT_CATALOG}
              coinBalance={coinBalance}
              onSendDirectGift={handleSendDirectGift}
              onUnblockUser={handleToggleBlock}
              onToggleBlock={handleToggleBlock}
              onReportUser={(u) =>
                setReportTarget({
                  type: 'USER',
                  id: u.uid,
                  label: `${u.displayName} (@${u.username})`,
                })
              }
              onSetPref={handleConversationPref}
              onDeleteMessage={handleDeleteDirectMessage}
              onUploadMedia={handleUploadChatMedia}
              onTyping={handleDirectTyping}
              onMarkRead={handleMarkConversationRead}
              onStartDirectMessage={handleStartDirectMessage}
              onOpenAuth={() => setActiveSection('signin')}
              prefs={conversationPrefs}
              presence={presence}
              typingUid={typingUid}
              isOfflineSimulated={isOffline}
            />
          )}

          {activeSection === 'games' && (
            <GamesView
              coinBalance={coinBalance}
              onBack={() => setActiveSection('profile')}
              onOpenFruitManor={() => setActiveSection('fruit-manor')}
              onOpenGoldenFlower={() => setActiveSection('golden-flower')}
              onOpenCoinFlip={() => setActiveSection('coin-flip')}
              onOpenFoodFeast={() => setActiveSection('food-feast')}
              onOpenPlinko={() => setActiveSection('plinko')}
              onOpenHiLo={() => setActiveSection('hi-lo')}
              onOpenRoulette={() => setActiveSection('roulette')}
            />
          )}

          {activeSection === 'coin-flip' && (
            <CoinFlipView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenAuth={() => setActiveSection('signin')}
            />
          )}

          {activeSection === 'food-feast' && (
            <FoodFeastView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenAuth={() => setActiveSection('signin')}
              onRecharge={() => setActiveSection('wallet')}
            />
          )}

          {activeSection === 'plinko' && (
            <PlinkoView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenAuth={() => setActiveSection('signin')}
            />
          )}

          {activeSection === 'hi-lo' && (
            <HiLoView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenAuth={() => setActiveSection('signin')}
            />
          )}

          {activeSection === 'roulette' && (
            <RouletteView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenAuth={() => setActiveSection('signin')}
            />
          )}

          {activeSection === 'fruit-manor' && (
            <FruitManorView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              onBack={() => setActiveSection('games')}
              onOpenHistory={() => setActiveSection('game-history')}
            />
          )}

          {activeSection === 'game-history' && (
            <GameHistoryView
              currentUser={currentUser}
              onBack={() => setActiveSection('fruit-manor')}
            />
          )}

          {activeSection === 'golden-flower' && (
            <GoldenFlowerView
              currentUser={currentUser}
              coinBalance={coinBalance}
              isOffline={isOffline}
              isAdminUser={isAdminUser}
              onBack={() => setActiveSection('games')}
              onOpenHistory={() => setActiveSection('gf-history')}
            />
          )}

          {activeSection === 'gf-history' && (
            <GfHistoryView
              uid={currentUser.uid}
              onBack={() => setActiveSection('golden-flower')}
            />
          )}

          {activeSection === 'wallet' && (
            <WalletView
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              tradingCoinBalance={tradingCoinBalance}
              transactions={transactions}
              currentUser={currentUser}
              coinsOnly={walletCoinsOnly}
              diamondsOnly={walletDiamondsOnly}
              onOpenSection={handleSelectSection}
              onBack={() => handleToggleWallet()}
              onToast={pushToast}
            />
          )}

          {activeSection === 'agency-reward' && currentUser && (
            <AgencyRewardView
              currentUser={currentUser}
              onBack={() => setActiveSection('wallet')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'coins-trading' && (
            <CoinsTradingView
              coinBalance={coinBalance}
              tradingCoinBalance={tradingCoinBalance}
              transactions={transactions}
              currentUser={currentUser}
              isAdminUser={isAdminUser}
              users={users}
              onTransferCoins={handleTransferCoins}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'super-agent-list' && (
            <AgentDirectoryView
              kind="SP"
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'agent-list' && (
            <AgentDirectoryView
              kind="AGENT"
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'agent-promote' && (
            <AgentPromoteView
              currentUser={currentUser}
              users={users}
              onPromoteUser={handlePromoteUser}
              onBack={() => setActiveSection('profile')}
              isOffline={isOffline}
            />
          )}

          {activeSection === 'my-agent' && currentUser && currentUser.accountType === 'USER' && (
            <MyAgentView
              currentUser={currentUser}
              users={users}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'my-agent' && currentUser && currentUser.accountType !== 'USER' && (
            <SuperAgencyManagementView
              type="AGENT"
              currentUser={currentUser}
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
              isOffline={isOffline}
              onShowToast={pushToast}
            />
          )}

          {activeSection === 'my-host' && (
            <SuperAgencyManagementView
              type="HOST"
              currentUser={currentUser}
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
              isOffline={isOffline}
              onShowToast={pushToast}
            />
          )}

          {activeSection === 'rank' && (
            <RankView
              currentUser={currentUser}
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'agent-ranking' && (
            <AgentRankingView
              currentUser={currentUser}
              users={users}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'invite' && (
            <InviteView
              currentUser={currentUser}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'invite-agent' && (
            <InviteAgentView
              currentUser={currentUser}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'store' && (
            <StoreView
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              transactions={transactions}
              currentUser={currentUser}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'deposit' && (
            <DepositView
              currentUser={currentUser}
              coinBalance={coinBalance}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'coins-convert' && (
            <CoinsConvertView
              currentUser={currentUser}
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'reward' && (
            <RewardView
              currentUser={currentUser}
              coinBalance={coinBalance}
              transactions={transactions}
              onBack={() => setActiveSection('profile')}
              onOpenLive={() => setActiveSection('discover')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'withdraw' && (
            <SalaryView
              currentUser={currentUser}
              diamondBalance={diamondBalance}
              transactions={transactions}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              allUsers={users}
              transactions={transactions}
              followingUids={followingUids}
              followersUids={followerUids}
              visitorUids={visitorUids}
              blockedUids={blockedUids}
              isAdminUser={isAdminUser}
              onOpenCoinsPage={() => {
                setWalletCoinsOnly(true);
                setWalletDiamondsOnly(false);
                walletReturnRef.current = 'profile';
                setActiveSection('wallet');
              }}
              onOpenDiamondsPage={() => {
                setWalletDiamondsOnly(true);
                setWalletCoinsOnly(false);
                walletReturnRef.current = 'profile';
                setActiveSection('wallet');
              }}
              friendsCount={followingUids.filter((uid) => followerUids.includes(uid)).length}
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              tradingCoinBalance={tradingCoinBalance}
              onUpdateProfile={async (updates) => {
                if (!currentUser) return;
                await updateOwnProfile(currentUser.uid, updates);
                pushToast('Profile saved', undefined, 'success');
              }}
              onUnblockUser={handleToggleBlock}
              onOpenUserProfile={setInspectedUser}
              onOpenSection={handleSelectSection}
              onOpenAuth={() => setActiveSection('signin')}
              onToggleFollow={handleToggleFollow}
              onStartMessage={handleStartDirectMessage}
              onToast={pushToast}
              onSignOut={async () => {
                await signOutFirebase();
                pushToast('Signed out');
              }}
            />
          )}

          {activeSection === 'edit-profile' && currentUser && (
            <EditProfileView
              currentUser={currentUser}
              settings={userSettings}
              onSaveSettings={handleSaveSettings}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
              isOffline={isOffline}
            />
          )}

          {activeSection === 'settings' && currentUser && (
            <SettingsView
              currentUser={currentUser}
              settings={userSettings}
              allUsers={users}
              blockedUids={blockedUids}
              onSaveSettings={handleSaveSettings}
              onUnblockUser={handleToggleBlock}
              onOpenSection={(section) => setActiveSection(section)}
              onSignOut={() => {
                void signOutFirebase();
                pushToast('Signed out');
              }}
              onBack={() => setActiveSection('profile')}
              onToast={pushToast}
              isOffline={isOffline}
            />
          )}

          {activeSection === 'honor' && currentUser && (
            <HonorLevelView
              currentUser={currentUser}
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              transactions={transactions}
              onBack={() => setActiveSection('profile')}
            />
          )}

          {activeSection === 'admin-panel' && isAdminUser && (
            <AdminPanelView
              currentUser={currentUser}
              rooms={rooms}
              reports={reports}
              promotions={promotions}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onWatchRoom={(roomId) => void openRoom(roomId)}
              onResolveReport={async (reportId) => {
                await resolveReportDoc(reportId);
              }}
              onToast={pushToast}
              onClose={handleCloseAdmin}
              isOffline={isOffline}
            />
          )}

          {activeSection === 'signin' && (
            <SignInView
              currentUser={currentUser}
              userEmail={firebaseUser?.email}
              needsEmailVerification={needsEmailVerification}
              needsOnboarding={needsOnboarding && !currentUser}
              defaultDisplayName={firebaseUser?.displayName ?? ''}
              onBackToDiscover={() => setActiveSection('discover')}
              onGoogleSignIn={async () => {
                await signInWithGooglePopup();
              }}
              onEmailSignIn={async (email, password) => {
                await signInWithEmailPassword(email, password);
              }}
              onEmailRegister={async (email, password, name) => {
                await registerWithEmailPassword(email, password, name);
              }}
              onSendPasswordReset={sendPasswordReset}
              onResendVerification={resendVerificationEmail}
              onRefreshVerification={handleRefreshVerification}
              onCompleteOnboarding={async (payload) => {
                const activeAuthUser = auth.currentUser ?? firebaseUser;
                if (!activeAuthUser) return;
                const created = await completeUserOnboarding(activeAuthUser, payload);
                setCurrentUser(created);
                setNeedsOnboarding(false);
                pushToast(
                  'Account created!',
                  `@${created.username} (${created.accountType})`,
                  'success'
                );
              }}
              onSignOut={async () => {
                await signOutFirebase();
                pushToast('Signed out');
              }}
              onOpenAdminPanel={() => setActiveSection('admin-panel')}
            />
          )}
          </div>
          </ErrorBoundary>
        </main>

        <RightRail
          users={users.filter((u) => !blockedUids.includes(u.uid))}
          presence={presence}
          coinBalance={coinBalance}
          diamondBalance={diamondBalance}
          onOpenUserProfile={(u) => setInspectedUser(u)}
          onStartDirectMessage={handleStartDirectMessage}
          onOpenCoinsConvert={() => setActiveSection('coins-convert')}
          onOpenDiamondsWithdraw={() => setActiveSection('withdraw')}
          onOpenWallet={handleToggleWallet}
          hideWallet={isBdAgent}
        />
      </div>

      <MobileBottomBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenGoLive={() => {
          if (requireSignedIn()) setGoLiveOpen(true);
        }}
        onOpenNotifications={() => setNotificationsOpen(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        unreadMessagesCount={unreadMessagesCount}
        isOfflineSimulated={isOffline}
      />
      </>
      )}

      {/* Modals & Drawers */}
      <GoLiveModal
        open={goLiveOpen}
        onClose={() => setGoLiveOpen(false)}
        onStartLiveRoom={handleStartLiveRoom}
      />

      <AuthModal
        open={authOpen}
        needsEmailVerification={
          activeSection === 'signin' ? false : needsEmailVerification
        }
        needsOnboarding={activeSection === 'signin' ? false : needsOnboarding && !currentUser}
        defaultDisplayName={firebaseUser?.displayName ?? ''}
        userEmail={firebaseUser?.email}
        onClose={() => setAuthOpen(false)}
        onGoogleSignIn={async () => {
          await signInWithGooglePopup();
          setAuthOpen(false);
        }}
        onEmailSignIn={async (email, password) => {
          await signInWithEmailPassword(email, password);
          setAuthOpen(false);
        }}
        onEmailRegister={async (email, password, name) => {
          await registerWithEmailPassword(email, password, name);
        }}
        onResendVerification={resendVerificationEmail}
        onRefreshVerification={handleRefreshVerification}
        onSignOut={async () => {
          await signOutFirebase();
          setAuthOpen(false);
          pushToast('Signed out');
        }}
        onCompleteOnboarding={async (payload) => {
          const activeAuthUser = auth.currentUser ?? firebaseUser;
          if (!activeAuthUser) return;
          const created = await completeUserOnboarding(activeAuthUser, payload);
          setCurrentUser(created);
          setNeedsOnboarding(false);
          pushToast(
            'Account created!',
            `@${created.username}`,
            'success'
          );
        }}
      />

      <UserProfileModal
        user={inspectedUser}
        isFollowing={
          inspectedUser ? followingUids.includes(inspectedUser.uid) : false
        }
        isBlocked={
          inspectedUser ? blockedUids.includes(inspectedUser.uid) : false
        }
        onClose={() => setInspectedUser(null)}
        onToggleFollow={handleToggleFollow}
        onStartMessage={handleStartDirectMessage}
        onToggleBlock={handleToggleBlock}
        onReportUser={(u) => {
          if (!requireSignedIn()) return;
          setInspectedUser(null);
          setReportTarget({
            type: 'USER',
            id: u.uid,
            label: `${u.displayName} (@${u.username})`,
          });
        }}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        notifications={mergedNotifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={(id) => {
          const me = currentUser;
          if (!me) return;
          setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
          );
          void markNotificationReadDoc(me.uid, id).catch(() => undefined);
        }}
        onMarkAllRead={() => {
          const me = currentUser;
          const unreadStored = notifications.filter((n) => !n.isRead).map((n) => n.id);
          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
          if (!me || unreadStored.length === 0) return;
          void markNotificationsReadDoc(me.uid, unreadStored).catch(() =>
            pushToast('Notifications', 'Unable to mark notifications read.', 'error')
          );
        }}
      />

      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitReport={handleSubmitReport}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
