<<<<<<< HEAD
import React, { useEffect, useMemo, useState } from 'react';
import { WifiOff, RefreshCw, Loader2 } from 'lucide-react';
=======
import { flushArcadeCredits } from './games/arcade/wallet';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WifiOff, RefreshCw, Loader2, Megaphone, X } from 'lucide-react';
import { assertCleanText } from './lib/profanity';
>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
import { onAuthStateChanged, User } from 'firebase/auth';
import { useUserProfile } from './lib/firestoreService';
import { fetchUserProfile } from './lib/firestoreService';
import {
  AccountPromotionRecord,
  AppSection,
  Conversation,
  DirectMessage,
  GiftCatalogItem,
  GuestSeat,
  JoinRequest,
  LiveRoom,
  NotificationItem,
  ReportRecord,
  RoomCategory,
  RoomComment,
  RoomMode,
  ToastMessage,
  UserProfile,
  WalletTransaction,
} from './types/app';
import { GIFT_CATALOG, INITIAL_NOTIFICATIONS } from './data/previewData';
import { auth } from './lib/firebase';
import {
<<<<<<< HEAD
=======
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
import { useUserProfile } from './lib/firestoreService';

function useAuthState() {
  const [user, setUser] = useState<User | null>(null);
  const [isSuspended, setIsSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSuspendedBlocker, setShowSuspendedBlocker] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        // Fetch the user profile to check isSuspended status
        const profile = await fetchUserProfile(firebaseUser.uid);
        setIsSuspended(profile?.isSuspended === true);
        setIsAdmin(
          firebaseUser.email &&
          (firebaseUser.email === 'niazskapp@gmail.com' ||
            firebaseUser.email === 'fayselsk@gmail.com')
        );
      } else {
        setIsSuspended(false);
        setIsAdmin(false);
      }
    });
    return () => unsubscribe();
  }, []);

  return { user, isSuspended, isAdmin, showSuspendedBlocker, setShowSuspendedBlocker };
}

function AccountSuspendedBlocker() {
  const { user, isSuspended, isAdmin, setShowSuspendedBlocker } = useAuthState();

  if (!isSuspended || !user) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center justify-center pt-16"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="bg-white/95 rounded-2xl p-8 w-full max-w-md text-center shadow-2xl">
        <div className="mb-6">
          <X className="text-3xl text-red-500 float-right" onClick={() => setShowSuspendedBlocker(false)} />
        </div>
        <h2 className="text-xl font-bold text-gray-800 mb-2">
          Account Suspended
        </h2>
        <p className="text-gray-600 mb-6">
          Your account has been suspended. You cannot access betting, gifting,
          live rooms, or chat features while suspended.
        </p>
        <p className="text-sm text-gray-500 mb-8">
          UID: {user.uid || 'unknown'}
        </p>
        {isAdmin ? (
          <div>
            <button
              className="bg-yellow-500 text-black px-4 py-2 rounded margin-right-2"
              onClick={() => setShowSuspendedBlocker(false)}
            >
              Continue as Admin
            </button>
            <button
              className="bg-gray-200 text-gray-700 px-4 py-2 rounded"
              onClick={() => setShowSuspendedBlocker(false)}
            >
              Close
            </button>
          </div>
        ) : (
          <button
            className="bg-gray-800 text-white px-6 py-3 rounded w-full margin-bottom-4"
            onClick={() => setShowSuspendedBlocker(false)}
          >
            Sign Out
          </button>
        )}
        <p className="text-xs text-gray-400">
          Contact support@addabuzz.live for appeals
        </p>
      </div>
    </div>
  );
}

function requireAuth() {
  const { user, isSuspended, isAdmin, showSuspendedBlocker, setShowSuspendedBlocker } =
    useAuthState();

  // Show suspension blocker if user is suspended
  useEffect(() => {
    setShowSuspendedBlocker(isSuspended);
  }, [isSuspended, setShowSuspendedBlocker]);

  // Defense-in-depth: block navigation for suspended users (client-side only)
  // These guards prevent suspended users from accessing features they shouldn't
  useEffect(() => {
    if (isSuspended) {
      // Block access to betting, gifting, live rooms, chat
      // This is enforced client-side; server-side rules also apply
      const preventAccess = () => {
        // Could set local state or show warnings here
      };
    }
  }, [isSuspended]);

  return null;
}

function AppRoot() {
  const { user, isSuspended, isAdmin, showSuspendedBlocker } = useAuthState();

  return (
    <>
      <AccountSuspendedBlocker />
      {/* Rest of the app */}
    </>
  );
}
  addRoomModeratorDoc,
>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
  adjustRoomViewerCountDoc,
  approveJoinRequestDoc,
  completeUserOnboarding,
  createLiveRoomDoc,
  endLiveRoomDoc,
  ensureConversationDoc,
  fetchUserProfile,
  isAdminBootstrapEmail,
  leaveRoomSeatDoc,
  postRoomMessageDoc,
  promoteUserToAgentDoc,
  registerWithEmailPassword,
  rejectJoinRequestDoc,
  reloadCurrentAuthUser,
  requestRoomSeatDoc,
  resendVerificationEmail,
  resolveReportDoc,
  seedStarterCommunityData,
  sendDirectMessageDoc,
  sendPasswordReset,
  sendVirtualGiftTransaction,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  submitReportDoc,
  subscribeConversationMessages,
  subscribeConversationsList,
  subscribeFollowsAndBlocks,
  subscribeLiveRooms,
  subscribePromotions,
  subscribePublicUsers,
  subscribeReports,
  subscribeRoomDetails,
  subscribeWalletData,
  toggleBlockDoc,
  toggleFollowDoc,
  updateOwnProfile,
  updateSeatStateDoc,
<<<<<<< HEAD
} from './lib/firestoreService';
=======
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
>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
import { SidebarNav } from './components/layout/SidebarNav';
import { MobileBottomBar, MobileTopBar } from './components/layout/MobileNav';
import { RightRail } from './components/layout/RightRail';
import { DiscoverView } from './components/views/DiscoverView';
import { FollowingView } from './components/views/FollowingView';
import { VideoLiveRoomView } from './components/views/VideoLiveRoomView';
import { AudioLiveRoomView } from './components/views/AudioLiveRoomView';
import { MultiGuestRoomView } from './components/views/MultiGuestRoomView';
import { useHashRoute } from './hooks/useHashRoute';
import {
  clearRoomRoute,
  modeForHash,
  navigateToRoomMode,
} from './lib/roomRoutes';
import { WalletView } from './components/views/WalletView';
import { MessagesView } from './components/views/MessagesView';
import { ProfileView } from './components/views/ProfileView';
import { AdminRolesView } from './components/views/AdminRolesView';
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

  // Hash route for the three separate live-room pages (#/video-live, #/audio-live, #/multi-guest)
  const hash = useHashRoute();
  const routedRoomMode = modeForHash(hash);

  // Firebase Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  // Suspension enforcement state
  const [isSuspended, setIsSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Suspension enforcement state
  const [isSuspended, setIsSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSuspendedBlocker, setShowSuspendedBlocker] = useState(false);

  // Suspension enforcement state
  const [isSuspended, setIsSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSuspendedBlocker, setShowSuspendedBlocker] = useState(false);

  // Live Firestore Collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeSeats, setActiveSeats] = useState<GuestSeat[]>([]);
  const [activeJoinRequests, setActiveJoinRequests] = useState<JoinRequest[]>([]);
  const [activeComments, setActiveComments] = useState<RoomComment[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<RoomCategory>('All');
  const [selectedMode, setSelectedMode] = useState<'ALL' | RoomMode>('ALL');

  // User-scoped Firestore State
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);
  const [coinBalance, setCoinBalance] = useState<number>(0);
  const [diamondBalance, setDiamondBalance] = useState<number>(0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeDirectMessages, setActiveDirectMessages] = useState<DirectMessage[]>([]);
  const [promotions, setPromotions] = useState<AccountPromotionRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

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

  const isAdminUser = Boolean(
    isEmailVerified && isAdminBootstrapEmail(firebaseUser?.email)
  );
  const needsEmailVerification = Boolean(firebaseUser && !isEmailVerified);

  // Sync suspended blocker visibility with suspension state
  useEffect(() => {
    const updateSuspendedBlocker = () => {
      setShowSuspendedBlocker(isSuspended);
    };
    updateSuspendedBlocker();
    const id = setInterval(updateSuspendedBlocker, 1000);
    return () => clearInterval(id);
  }, [isSuspended, setShowSuspendedBlocker]);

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
    if (!fbUser.emailVerified) {
      setCurrentUser(null);
      setNeedsOnboarding(false);
      return;
    }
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
        setTransactions([]);
        setConversations([]);
        setPromotions([]);
        setReports([]);
        setAuthReady(true);
        return;
      }

      try {
        await syncSignedInProfile(fbUser);
      } catch (error) {
        pushToast(
          'Profile lookup error',
          error instanceof Error ? error.message : 'Unable to load profile.',
          'error'
        );
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

<<<<<<< HEAD
=======
// 1b. Fetch user profile to check isSuspended status
  useEffect(() => {
    const loadUserSuspension = async () => {
      if (!firebaseUser) return;
      try {
        const profile = await fetchUserProfile(firebaseUser.uid);
        setIsSuspended(profile?.isSuspended === true);
        setIsAdmin(
          firebaseUser.email &&
          (firebaseUser.email === 'niazskapp@gmail.com' ||
            firebaseUser.email === 'fayselsk@gmail.com')
        );
      } catch (error) {
        console.error('Failed to fetch user profile for suspension check:', error);
        setIsSuspended(false);
        setIsAdmin(false);
      }
    };
    loadUserSuspension();
  }, [firebaseUser?.uid]);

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

>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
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
  useEffect(() => {
    const unsubUsers = subscribePublicUsers(
      (list) => {
        setUsers(list);
        if (firebaseUser) {
          const mine = list.find((u) => u.uid === firebaseUser.uid);
          if (mine) setCurrentUser(mine);
        }
      },
      (err) => pushToast('Users sync error', err.message, 'error')
    );

    const unsubRooms = subscribeLiveRooms(
      (list) => setRooms(list),
      (err) => pushToast('Live rooms sync error', err.message, 'error')
    );

    return () => {
      unsubUsers();
      unsubRooms();
    };
  }, [firebaseUser?.uid]);

  // 3. Authenticated user subscriptions (Wallet, Follows/Blocks, Conversations, Promotions, Reports)
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser) return;

    const unsubWallet = subscribeWalletData(
      currentUser.uid,
      (coins, diamonds) => {
        setCoinBalance(coins);
        setDiamondBalance(diamonds);
      },
      (txs) => setTransactions(txs)
    );

    const unsubSocial = subscribeFollowsAndBlocks(
      currentUser.uid,
      (f) => setFollowingUids(f),
      (b) => setBlockedUids(b)
    );

    const unsubConvs = subscribeConversationsList(currentUser.uid, (convs) => {
      setConversations(convs);
      if (convs.length > 0 && !activeConversationId) {
        setActiveConversationId(convs[0].conversationId);
      }
    });

    const canModerate =
      currentUser.accountType === 'SUPER_AGENT' || isAdminUser;

    const unsubPromos = canModerate
      ? subscribePromotions((recs) => setPromotions(recs))
      : () => {};

    const unsubReports = subscribeReports(
      currentUser.uid,
      canModerate,
      (reps) => setReports(reps)
    );

    return () => {
      unsubWallet();
      unsubSocial();
      unsubConvs();
      unsubPromos();
      unsubReports();
    };
  }, [authReady, firebaseUser?.uid, currentUser?.uid, currentUser?.accountType, isAdminUser]);

  // 4. Active Live Room details subscription (seats, join requests, messages) + viewer count
  useEffect(() => {
    if (!activeRoomId) {
      setActiveSeats([]);
      setActiveJoinRequests([]);
      setActiveComments([]);
      return;
    }

    const unsub = subscribeRoomDetails(activeRoomId, {
      onSeats: (s) => setActiveSeats(s),
      onJoinRequests: (r) => setActiveJoinRequests(r),
      onMessages: (m) => setActiveComments(m),
    });

    void adjustRoomViewerCountDoc(activeRoomId, 1);

    return () => {
      unsub();
      void adjustRoomViewerCountDoc(activeRoomId, -1);
    };
  }, [activeRoomId, currentUser?.uid]);

  // 5. Active Direct Message thread subscription
  useEffect(() => {
    if (!activeConversationId || !currentUser) {
      setActiveDirectMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(
      activeConversationId,
      currentUser.uid,
      (msgs) => setActiveDirectMessages(msgs)
    );
    return () => unsub();
  }, [activeConversationId, currentUser?.uid]);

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
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeRoomId, isOffline]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.roomId === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  // Keep the URL hash in sync: if a room route is present but no room is open,
  // drop the stale route so the app returns to normal navigation.
  useEffect(() => {
    if (!activeRoomId && routedRoomMode) {
      clearRoomRoute();
    }
  }, [activeRoomId, routedRoomMode]);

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
    return [...dynamic, ...notifications];
  }, [activeRoom, currentUser, activeJoinRequests, promotions, notifications]);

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
    if (isSuspended) {
      setAuthOpen(true);
      pushToast('Account suspended', 'Your account is currently suspended. Contact support@addabuzz.live for appeals.', 'error');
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

  const handleStartLiveRoom = async (payload: {
    title: string;
    description: string;
    category: Exclude<RoomCategory, 'All'>;
    mode: RoomMode;
    isPrivateFollowersOnly: boolean;
  }) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      const roomId = await createLiveRoomDoc(me, payload);
      setGoLiveOpen(false);
      setActiveRoomId(roomId);
      navigateToRoomMode(payload.mode);
      pushToast('Live room created in Firestore', payload.title, 'success');
    } catch (err) {
      pushToast(
        'Could not create live room',
        err instanceof Error ? err.message : 'Firestore write rejected.',
        'error'
      );
    }
  };

  const handleEndRoom = async (roomId: string) => {
    try {
      await endLiveRoomDoc(roomId);
      setActiveRoomId(null);
      pushToast('Live room ended', 'Room status updated to ENDED in Firestore.');
    } catch (err) {
      pushToast(
        'End room failed',
        err instanceof Error ? err.message : 'Unable to end room.',
        'error'
      );
    }
  };

  const handleSendRoomComment = async (roomId: string, text: string) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await postRoomMessageDoc(roomId, me, text);
    } catch (err) {
      pushToast(
        'Comment failed',
        err instanceof Error ? err.message : 'Unable to post message.',
        'error'
      );
    }
  };

<<<<<<< HEAD
  const handleSendGift = async (roomId: string, gift: GiftCatalogItem) => {
=======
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
    if (isSuspended) {
      pushToast('Account suspended', 'Your account is currently suspended. Contact support@addabuzz.live for appeals.', 'error');
      return 0;
    }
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
>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
    const me = requireSignedIn();
    if (!me) return;
    const room = rooms.find((r) => r.roomId === roomId);
    const host = users.find((u) => u.uid === room?.hostUid);
    try {
      await sendVirtualGiftTransaction(
        roomId,
        me,
        host?.username ?? 'host',
        gift
      );
      pushToast(
        `Sent ${gift.name}`,
        `Atomic Firestore transaction recorded (-${gift.price} ${
          gift.currency === 'COIN' ? 'Coins' : 'Diamonds'
        }).`,
        'success'
      );
    } catch (err) {
      pushToast(
        'Gift failed',
        err instanceof Error ? err.message : 'Unable to process gift.',
        'warning'
      );
    }
  };

  const handleRequestSeat = async (roomId: string, seatNumber: number) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await requestRoomSeatDoc(roomId, me, seatNumber);
      pushToast(
        `Seat ${seatNumber} requested`,
        'Host can approve from Guests & Requests.',
        'info'
      );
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
    try {
      const assignedSeat = await approveJoinRequestDoc(roomId, request);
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
    try {
      await rejectJoinRequestDoc(roomId, request);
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
    try {
      await updateSeatStateDoc(roomId, seat.seatNumber, {
        status: seat.status === 'LOCKED' ? 'AVAILABLE' : 'LOCKED',
      });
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
    try {
      await updateSeatStateDoc(roomId, seatNumber, {
        status: 'AVAILABLE',
        occupantUid: '',
        occupantName: '',
        occupantUsername: '',
        occupantAvatarColor: '#6366F1',
        isMuted: false,
        isSpeaking: false,
      });
      pushToast(`Guest removed from Seat ${seatNumber}`);
    } catch (err) {
      pushToast(
        'Remove guest failed',
        err instanceof Error ? err.message : 'Permission denied.',
        'error'
      );
    }
  };

  const handleLeaveSeat = async (roomId: string, seatNumber: number) => {
    try {
      await leaveRoomSeatDoc(roomId, seatNumber);
      pushToast(`Stepped down from Seat ${seatNumber}`);
    } catch (err) {
      pushToast(
        'Step down failed',
        err instanceof Error ? err.message : 'Unable to leave seat.',
        'error'
      );
    }
  };

  const handlePromoteUserToAgent = async (target: UserProfile) => {
    const me = requireSignedIn();
    if (!me) return;
    try {
      await promoteUserToAgentDoc(me, target);
      pushToast(
        `Promoted @${target.username} to Agent`,
        'Immutable Firestore promotion audit record saved.',
        'success'
      );
    } catch (err) {
      pushToast(
        'Promotion rejected',
        err instanceof Error ? err.message : 'Authorization failed.',
        'error'
      );
    }
  };

  const handleStartDirectMessage = async (targetUser: UserProfile) => {
    const me = requireSignedIn();
    if (!me || targetUser.uid === me.uid) return;
    if (isSuspended) {
      pushToast('Account suspended', 'Your account is currently suspended. Contact support@addabuzz.live for appeals.', 'error');
      return;
    }
    try {
      const convId = await ensureConversationDoc(me.uid, targetUser.uid);
      setActiveConversationId(convId);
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
    text: string
  ) => {
    const me = requireSignedIn();
    if (!me) return;
<<<<<<< HEAD
    const memberUids = [me.uid, partnerUid].sort();
=======
    if (isSuspended) {
      pushToast('Account suspended', 'Your account is currently suspended. Contact support@addabuzz.live for appeals.', 'error');
      return;
    }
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
>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
    try {
      await sendDirectMessageDoc(conversationId, memberUids, me.uid, text);
    } catch (err) {
      pushToast(
        'Message failed',
        err instanceof Error ? err.message : 'Unable to send message.',
        'error'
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
        'Safety report saved to Firestore',
        'Queued in Roles & Safety for moderation review.',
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

  const handleSeedStarterData = async () => {
    if (!isAdminUser) {
      pushToast(
        'Admin only',
        'Starter community seeding requires the project admin account.',
        'warning'
      );
      return;
    }
    try {
      await seedStarterCommunityData();
      pushToast(
        'Starter rooms & creators seeded',
        'Real documents written to Firestore addabuzz-live-usa.',
        'success'
      );
    } catch (err) {
      pushToast(
        'Seed failed',
        err instanceof Error ? err.message : 'Unable to seed starter data.',
        'error'
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08090E] text-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
          <span>Connecting to AddaBuzz Live USA...</span>
        </div>
      </div>
    );
  }

<<<<<<< HEAD
=======
  // Account suspended blocker - fullscreen overlay when user is suspended
  if (isSuspended && firebaseUser) {
    return (
      <div
        className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center justify-center pt-16"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="bg-white/95 rounded-2xl p-8 w-full max-w-md text-center shadow-2xl">
          <div className="mb-6">
            <X className="text-3xl text-red-500 float-right" onClick={() => setShowSuspendedBlocker(false)} />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">
            Account Suspended
          </h2>
          <p className="text-gray-600 mb-6">
            Your account has been suspended. You cannot access betting, gifting,
            live rooms, or chat features while suspended.
          </p>
          <p className="text-sm text-gray-500 mb-8">
            UID: {firebaseUser.uid || 'unknown'}
          </p>
          {!isAdmin ? (
            <button
              className="bg-gray-800 text-white px-6 py-3 rounded w-full margin-bottom-4"
              onClick={() => setShowSuspendedBlocker(false)}
            >
              Sign Out
            </button>
          ) : (
            <div>
              <button
                className="bg-yellow-500 text-black px-4 py-2 rounded margin-right-2"
                onClick={() => setShowSuspendedBlocker(false)}
              >
                Continue as Admin
              </button>
              <button
                className="bg-gray-200 text-gray-700 px-4 py-2 rounded"
                onClick={() => setShowSuspendedBlocker(false)}
              >
                Close
              </button>
            </div>
          )}
          <p className="text-xs text-gray-400">
            Contact support@addabuzz.live for appeals
          </p>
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

>>>>>>> 4bb7c61 (feat: enforce hard user suspension in Firestore rules and client guard)
  // Fullscreen Live Room View
  if (activeRoom) {
    const host = users.find((u) => u.uid === activeRoom.hostUid) ??
      currentUser ?? {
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
        isOnline: true,
        showPresence: true,
        lastActiveLabel: 'Live now',
      };

    // Each room mode renders its own page component (see roomRoutes).
    const roomMode = routedRoomMode ?? activeRoom.mode;
    const RoomScreen =
      roomMode === 'VIDEO'
        ? VideoLiveRoomView
        : roomMode === 'AUDIO'
          ? AudioLiveRoomView
          : MultiGuestRoomView;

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

        <RoomScreen
          room={activeRoom}
          seats={activeSeats.length > 0 ? activeSeats : activeRoom.seats}
          joinRequests={activeJoinRequests}
          comments={activeComments}
          host={host}
          currentUser={currentUser}
          isAdminUser={isAdminUser}
          gifts={GIFT_CATALOG}
          coinBalance={coinBalance}
          diamondBalance={diamondBalance}
          isFollowingHost={followingUids.includes(host.uid)}
          isOfflineSimulated={isOffline}
          onLeaveRoom={() => {
            setActiveRoomId(null);
            clearRoomRoute();
          }}
          onEndRoom={handleEndRoom}
          onToggleFollow={handleToggleFollow}
          onSendComment={handleSendRoomComment}
          onSendGift={handleSendGift}
          onRequestSeat={handleRequestSeat}
          onLeaveSeat={handleLeaveSeat}
          onApproveJoinRequest={handleApproveJoinRequest}
          onRejectJoinRequest={handleRejectJoinRequest}
          onToggleSeatLock={handleToggleSeatLock}
          onToggleMuteGuest={handleToggleMuteGuest}
          onRemoveGuest={handleRemoveGuest}
          onShareRoom={(r) => {
            if (navigator.clipboard?.writeText) {
              navigator.clipboard
                .writeText(`${window.location.origin}/room/${r.roomId}`)
                .catch(() => {});
            }
            pushToast('Room link copied', r.title, 'success');
          }}
          onOpenReportRoom={(r) => {
            if (!requireSignedIn()) return;
            setReportTarget({ type: 'ROOM', id: r.roomId, label: r.title });
          }}
          onOpenProfile={(u) => setInspectedUser(u)}
          onOpenAuth={() => setAuthOpen(true)}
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
    <div className="min-h-screen bg-[#08090E] text-[#F4F6FB] flex flex-col">
      {isOffline && (
        <div className="bg-amber-950/90 border-b border-amber-500/40 px-4 py-2.5 text-xs text-amber-100 flex items-center justify-between gap-3">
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

      <MobileTopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenGoLive={() => {
          if (requireSignedIn()) setGoLiveOpen(true);
        }}
        onOpenNotifications={() => setNotificationsOpen(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        unreadMessagesCount={unreadMessagesCount}
        isOfflineSimulated={isOffline}
        isSignedIn={Boolean(currentUser)}
      />

      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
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
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
          {activeSection === 'discover' && (
            <DiscoverView
              rooms={rooms}
              users={users}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              selectedMode={selectedMode}
              onSelectMode={setSelectedMode}
              followingUids={followingUids}
              blockedUids={blockedUids}
              isAdminUser={isAdminUser}
              onToggleFollow={handleToggleFollow}
              onJoinRoom={(r) => {
                setActiveRoomId(r.roomId);
                navigateToRoomMode(r.mode);
              }}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenGoLive={() => {
                if (requireSignedIn()) setGoLiveOpen(true);
              }}
              onSeedStarterData={handleSeedStarterData}
              unreadNotificationsCount={unreadNotificationsCount}
            />
          )}

          {activeSection === 'following' && (
            <FollowingView
              rooms={rooms}
              users={users}
              followingUids={followingUids}
              blockedUids={blockedUids}
              onToggleFollow={handleToggleFollow}
              onJoinRoom={(r) => {
                setActiveRoomId(r.roomId);
                navigateToRoomMode(r.mode);
              }}
              onOpenUserProfile={(u) => setInspectedUser(u)}
              onGoToDiscover={() => setActiveSection('discover')}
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
              onSendDirectMessage={handleSendDirectMessage}
              onUnblockUser={handleToggleBlock}
              onOpenAuth={() => setActiveSection('signin')}
              isOfflineSimulated={isOffline}
            />
          )}

          {activeSection === 'wallet' && (
            <WalletView
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              transactions={transactions}
              gifts={GIFT_CATALOG}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              allUsers={users}
              followingUids={followingUids}
              blockedUids={blockedUids}
              coinBalance={coinBalance}
              diamondBalance={diamondBalance}
              isOfflineSimulated={isOffline}
              onToggleOfflineSimulated={() => setOfflineSimulated((v) => !v)}
              onUpdateProfile={async (updates) => {
                if (!currentUser) return;
                await updateOwnProfile(currentUser.uid, updates);
                pushToast('Profile saved to Firestore', undefined, 'success');
              }}
              onUnblockUser={handleToggleBlock}
              onOpenSection={setActiveSection}
              onOpenAuth={() => setActiveSection('signin')}
              onSignOut={async () => {
                await signOutFirebase();
                pushToast('Signed out');
              }}
            />
          )}

          {activeSection === 'admin' && (
            <AdminRolesView
              currentUser={currentUser}
              isAdminUser={isAdminUser}
              users={users}
              promotions={promotions}
              reports={reports}
              onPromoteUserToAgent={handlePromoteUserToAgent}
              onResolveReport={async (reportId) => {
                await resolveReportDoc(reportId);
                pushToast('Report marked resolved', undefined, 'success');
              }}
              onSeedStarterData={handleSeedStarterData}
              onOpenAuth={() => setActiveSection('signin')}
              isOffline={isOffline}
            />
          )}

          {activeSection === 'signin' && (
            <SignInView
              currentUser={currentUser}
              userEmail={firebaseUser?.email}
              needsEmailVerification={needsEmailVerification}
              needsOnboarding={needsOnboarding}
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
                  'Account created in Firestore!',
                  `@${created.username} (${created.accountType})`,
                  'success'
                );
              }}
              onSignOut={async () => {
                await signOutFirebase();
                pushToast('Signed out');
              }}
              onOpenAdminPanel={() => setActiveSection('admin')}
            />
          )}
        </main>

        <RightRail
          users={users.filter((u) => !blockedUids.includes(u.uid))}
          coinBalance={coinBalance}
          diamondBalance={diamondBalance}
          onOpenUserProfile={(u) => setInspectedUser(u)}
          onStartDirectMessage={handleStartDirectMessage}
          onOpenWallet={() => setActiveSection('wallet')}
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
        needsOnboarding={activeSection === 'signin' ? false : needsOnboarding}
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
            'Account created in Firestore!',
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
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
        }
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
