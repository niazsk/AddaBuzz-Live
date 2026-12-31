import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  increment,
  Unsubscribe,
  DocumentSnapshot,
  DocumentData,
  DocumentReference,
  Transaction,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { classifySyncError, listenWithRetry } from './sync';
import { sendNotificationDoc } from './chatService';
import { fetchUserCapacity, deleteUserDirectoryEntry, syncUserDirectory } from './userDirectoryService';
import {
  AGENCY_SHARE_AGENT_DEPOSIT,
  AGENCY_SHARE_PERCENT,
  AGENCY_SHARE_SP_DEPOSIT,
  AGENCY_SHARE_VALIDITY_DAYS,
  AgencyShareRole,
  agencySharePercent,
  agencyShareThreshold as getAgencyShareThreshold,
  agencyShareWindowEndMs,
  agencyTierLevel,
  computeAgencyShareAmounts,
  commissionRewardMaturityDiamonds,
  commissionRewardTermEndMs,
  computeDepositReward,
  depositTierClaim,
  depositTermDays,
  DEPOSIT_BONUS_PERCENT,
  DEPOSIT_DAY_MS,
  DEPOSIT_MAX_AMOUNT,
  DEPOSIT_MIN_AMOUNT,
  DEPOSIT_REWARD_WINDOW_DAYS,
  DEPOSIT_TERM_DAYS,
  MULTI_GUEST_MIN_SESSION_MINUTES,
  MULTI_GUEST_TERM_DAYS,
  multiGuestDailyEligibility,
  multiGuestMaturityDiamonds,
  multiGuestPackLocked,
  multiGuestRemainingDays,
  multiGuestTier,
} from './depositPolicy';
import {
  endLiveRoomInTx,
  normalizeSeatCount,
  SUPPORTED_SEAT_COUNTS,
} from './roomLifecycle';
import { canActorTransitionRole, isEligibleHostAgency } from './rolePolicy';
import {
  AccountPromotionRecord,
  AdminAuditRecord,
  AdminWalletSnapshot,
  AgencyCommissionStoryRecord,
  AgencyMemberRecord,
  AnnouncementRecord,
  Conversation,
  CreateLiveRoomPayload,
  CurrencyType,
  DirectMessage,
  GenderOption,
  GiftCatalogItem,
  GuestSeat,
  JoinRequest,
  LanguageCode,
  LiveRoom,
  NotificationPrefs,
  ReportRecord,
  RewardProfile,
  RoomCategory,
  RoomComment,
  RoomModerator,
  RoomMode,
  UserProfile,
  UserSettings,
  WalletTransaction,
} from '../types/app';
import {
  CHECK_IN_REWARDS,
  REWARD_TASKS,
  rewardDayKey,
  RewardTaskId,
} from '../rewards/config';
import type { LuckyGiftBox, LuckyRollV2 as LuckyRoll } from '../data/luckyGifts';
import type { RoomCommentKind } from '../types/app';

export const ADMIN_BOOTSTRAP_EMAIL = 'niazskapp@gmail.com';
export const ADMIN_BOOTSTRAP_EMAILS = [
  'niazskapp@gmail.com',
  'fayselsk@gmail.com',
];

export const SP_BOOTSTRAP_EMAILS = ['ranababu78@gmail.com'];

export function isAdminBootstrapEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_BOOTSTRAP_EMAILS.includes(email.trim().toLowerCase());
}

export function isSuperAgentBootstrapEmail(email?: string | null): boolean {
  if (!email) return false;
  return SP_BOOTSTRAP_EMAILS.includes(email.trim().toLowerCase());
}

export const ADMIN_PLATFORM_ID = '111111';
export const SP_PLATFORM_ID = '112200';
// The single main BD Agent account uses this reserved platform ID.
export const BD_AGENT_PLATFORM_ID = '111112';
export const USER_PLATFORM_ID_START = 112201;

const SIGNUP_FULL_MESSAGE =
  'AddaBuzz is full right now (3,000 members). Please try again later.';

/**
 * Pre-flight check for the Supabase user cap. Deliberately fail-open: if
 * the directory API is not deployed/reachable, Firestore signup continues
 * and the Postgres trigger remains the hard backstop.
 */
async function assertSignupCapacity(): Promise<void> {
  const capacity = await fetchUserCapacity().catch(() => null);
  if (capacity?.ready && capacity.full) {
    throw new Error(SIGNUP_FULL_MESSAGE);
  }
}

/**
 * Mirrors a Firestore profile into the Supabase directory after a write.
 * Fire-and-forget: the directory is a read model, so a mirror failure must
 * never fail the original profile update.
 */
export function mirrorUserToDirectory(uid: string): void {
  if (!uid) return;
  void syncUserDirectory(uid).catch(() => {
    /* ignore — Firestore remains the source of truth */
  });
}

// The main BD Agent is a separate role ('BD Agent') with platform ID 111112.
// Regular Super Agents use 'SP'. They are never conflated.
export function isBdAgentProfile(user: UserProfile | null | undefined): boolean {
  return user?.accountType === 'BD Agent' && user.platformId === BD_AGENT_PLATFORM_ID;
}

export function accountRoleLabel(user: UserProfile | null | undefined): string {
  if (!user) return 'User';
  if (isBdAgentProfile(user)) return 'BD Agent';
  if (user.accountType === 'SP') return 'SP';
  if (user.accountType === 'AGENT') return 'Agent';
  return 'User';
}

export type CoinTransferRole = 'ADMIN' | 'BD_AGENT' | 'SP' | 'AGENT' | 'USER';

export function resolveCoinTransferRole(
  user: UserProfile | null | undefined,
  isAdminUser = false
): CoinTransferRole {
  if (isAdminUser) return 'ADMIN';
  if (isBdAgentProfile(user)) return 'BD_AGENT';
  if (user?.accountType === 'SP') return 'SP';
  if (user?.accountType === 'AGENT') return 'AGENT';
  return 'USER';
}

/**
 * Allowed coin transfer hierarchy (Coins Trading Balance transfer, 100%):
 *   BD Agent -> SP                            (recipient Coins Trading Balance)
 *   SP       -> Agent / User                  (recipient Main Balance)
 *   Agent    -> User                          (recipient Main Balance)
 *   Admin    -> BD Agent / SP / Agent         (recipient Coins Trading Balance)
 */
export function canTransferCoinsTo(
  senderRole: CoinTransferRole,
  recipient: UserProfile
): boolean {
  switch (senderRole) {
    case 'ADMIN':
      return (
        recipient.accountType === 'BD Agent' ||
        recipient.accountType === 'SP' ||
        recipient.accountType === 'AGENT'
      );
    case 'BD_AGENT':
      return recipient.accountType === 'SP';
    case 'SP':
      return recipient.accountType === 'AGENT' || recipient.accountType === 'USER';
    case 'AGENT':
      return recipient.accountType === 'USER';
    default:
      return false;
  }
}

/**
 * Where a Coins Trading Balance transfer lands.
 *   BD Agent -> SP            -> Coins Trading Balance
 *   SP       -> Agent / User  -> Main Balance
 *   Agent    -> User          -> Main Balance
 *   Admin    -> agency wallet -> Coins Trading Balance
 */
export function transferDestination(
  senderRole: CoinTransferRole,
  recipient: UserProfile
): 'TRADING' | 'MAIN' {
  if (senderRole === 'ADMIN') return recipient.accountType === 'USER' ? 'MAIN' : 'TRADING';
  if (senderRole === 'BD_AGENT') return 'TRADING';
  return 'MAIN';
}

/**
 * Diamonds Withdraw ladder - the target receives at most 97% of the withdrawn
 * diamonds in its Coins Trading Balance:
 *   User  -> Agent
 *   Agent -> SP
 *   SP    -> BD Agent
 * The BD Agent sits on top of the ladder and can only self-withdraw.
 */
export function canWithdrawDiamondsTo(
  sender: UserProfile | null | undefined,
  target: UserProfile | null | undefined
): boolean {
  if (!sender || !target) return false;
  if (sender.uid === target.uid) return false;
  if (sender.accountType === 'USER') return target.accountType === 'AGENT';
  if (sender.accountType === 'AGENT') return target.accountType === 'SP';
  if (sender.accountType === 'SP') return isBdAgentProfile(target);
  return false;
}

export function withdrawTargetErrorMessage(sender: UserProfile): string {
  if (sender.accountType === 'USER') {
    return 'Users can only withdraw diamonds to an Agent.';
  }
  if (sender.accountType === 'AGENT') {
    return 'Agents can only withdraw diamonds to an SP.';
  }
  if (sender.accountType === 'SP') {
    return 'SP can only withdraw diamonds to the BD Agent.';
  }
  return 'You cannot withdraw diamonds to this account.';
}

async function nextUserPlatformId(): Promise<string> {
  const ref = doc(db, 'counters', 'platformIds');
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, { next: USER_PLATFORM_ID_START + 1 });
      return String(USER_PLATFORM_ID_START);
    }
    const cur = Math.max(Number(snap.data().next) || USER_PLATFORM_ID_START, USER_PLATFORM_ID_START);
    tx.set(ref, { next: cur + 1 });
    return String(cur);
  });
}

const clampStr = (val: string, max: number) => val.trim().slice(0, max);

export { normalizeSeatCount, SUPPORTED_SEAT_COUNTS };

const formatTimestamp = (ts: unknown): string => {
  if (ts instanceof Timestamp) {
    const d = ts.toDate();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return 'Just now';
};

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  await assertSignupCapacity();
  const result = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  if (displayName && displayName.trim()) {
    await updateProfile(result.user, {
      displayName: displayName.trim().slice(0, 64),
    });
  }
  if (!result.user.emailVerified) {
    await sendEmailVerification(result.user);
  }
  return result.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No signed-in user to verify.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function profileFromData(d: { [key: string]: any }): UserProfile {
  return {
    uid: String(d.uid),
    platformId: String(d.platformId),
    username: String(d.username),
    displayName: String(d.displayName),
    bio: String(d.bio ?? ''),
    country: String(d.country ?? 'United States'),
    gender: (d.gender as GenderOption) ?? 'Prefer not to say',
    accountType: d.accountType,
    avatarColor: String(d.avatarColor ?? '#6366F1'),
    coverGradient: String(
      d.coverGradient ??
        'linear-gradient(135deg, #3B0764 0%, #1E3A8A 60%, #09090E 100%)'
    ),
    avatarUrl: d.avatarUrl ? String(d.avatarUrl) : undefined,
    coverUrl: d.coverUrl ? String(d.coverUrl) : undefined,
    followersCount: Number(d.followersCount ?? 0),
    followingCount: Number(d.followingCount ?? 0),
    visitorsCount: Number(d.visitorsCount ?? 0),
    isOnline: Boolean(d.isOnline ?? true),
    showPresence: Boolean(d.showPresence ?? true),
    lastActiveLabel: String(d.lastActiveLabel ?? 'Online'),
    isNewCreator: Boolean(d.isNewCreator ?? false),
    isSuspended: Boolean(d.isSuspended ?? false),
    frameId: d.frameId ? String(d.frameId) : undefined,
    giftedCoins: Number(d.giftedCoins ?? 0) || undefined,
    nameFrameId: d.nameFrameId ? String(d.nameFrameId) : undefined,
    ownedFrameIds: Array.isArray(d.ownedFrameIds)
      ? (d.ownedFrameIds as unknown[]).filter((id): id is string => typeof id === 'string')
      : undefined,
    ownedNameFrameIds: Array.isArray(d.ownedNameFrameIds)
      ? (d.ownedNameFrameIds as unknown[]).filter((id): id is string => typeof id === 'string')
      : undefined,
  };
}

// One-shot Listen attach: the Listen channel often still delivers while
// getDoc/runQuery are quota-blocked, so it is the last resort before giving up.
function listenDocOnce(
  ref: ReturnType<typeof doc>,
  timeoutMs: number
): Promise<DocumentSnapshot<DocumentData> | null> {
  return new Promise((resolve) => {
    let settled = false;
    let unsub: Unsubscribe = () => undefined;
    const finish = (snap: DocumentSnapshot<DocumentData> | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      unsub();
      resolve(snap);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    unsub = listenWithRetry(
      ref,
      (snap) => {
        if (!snap.metadata.fromCache) finish(snap);
      },
      () => finish(null)
    );
  });
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    // Cache-first: a refresh must boot instantly from the persisted cache even
    // while the server read quota is paused; live listeners correct it later.
    const cached = await getDocFromCache(ref).catch(() => null);
    if (cached && cached.exists()) return profileFromData(cached.data());
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      if (classifySyncError(error) === 'fatal') throw error;
      snap = await listenDocOnce(ref, 12000);
      if (!snap) throw error;
    }
    if (!snap.exists()) return null;
    return profileFromData(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ---------------------------------------------------------------------------
// Batch profile resolver
//
// The public user subscription is capped (subscribePublicUsers: limit 60), so
// followers / following / visitors / request senders / live room hosts outside
// that list would otherwise vanish from the UI. Profiles are fetched by uid in
// chunks that respect Firestore's `in` limit, de-duplicated and cached.
// ---------------------------------------------------------------------------
const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;
const IN_QUERY_LIMIT = 30;
const profileCache = new Map<string, { profile: UserProfile; at: number }>();

/** Profiles for the given uids, loading (and caching) the missing ones. */
export async function resolveUserProfiles(uids: string[]): Promise<UserProfile[]> {
  const unique = Array.from(
    new Set(uids.filter((uid) => typeof uid === 'string' && uid.trim().length > 0))
  );
  const now = Date.now();
  const missing = unique.filter((uid) => {
    const hit = profileCache.get(uid);
    return !hit || now - hit.at > PROFILE_CACHE_TTL_MS;
  });
  for (let i = 0; i < missing.length; i += IN_QUERY_LIMIT) {
    const chunk = missing.slice(i, i + IN_QUERY_LIMIT);
    try {
      const snap = await getDocs(
        query(collection(db, 'users'), where(documentId(), 'in', chunk))
      );
      snap.docs.forEach((d) => {
        profileCache.set(d.id, { profile: profileFromData(d.data()), at: now });
      });
    } catch {
      // A failed chunk must never break the UI: unresolved uids are retried
      // on the next call.
    }
  }
  return unique
    .map((uid) => profileCache.get(uid)?.profile)
    .filter((p): p is UserProfile => Boolean(p));
}

export async function fetchAgencyBinding(uid: string): Promise<{
  superAgentUid: string;
  hostAgencyUid: string;
  isHost: boolean;
  agentId: string;
}> {
  const snap = await getDoc(doc(db, 'users', uid));
  const d = snap.exists() ? snap.data() : {};
  return {
    superAgentUid: String(d.superAgentUid ?? ''),
    hostAgencyUid: String(d.hostAgencyUid ?? ''),
    isHost: d.isHost === true,
    agentId: String(d.agentId ?? ''),
  };
}

export function subscribeUserProfile(
  uid: string,
  onProfile: (profile: UserProfile) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'users', uid);
  return listenWithRetry(
    ref,
    (snap) => {
      if (snap.exists()) onProfile(profileFromData(snap.data()));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      } catch (err) {
        if (onError && err instanceof Error) onError(err);
      }
    }
  );
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const normalized = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (normalized.length < 3 || normalized.length > 32) return false;
  const path = `usernames/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

const USERNAME_PATTERN = /^[a-z0-9_]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
}

/**
 * Renames the signed-in account's username. The uniqueness index is claimed
 * first, the profile is updated in the same batch, and the old index entry is
 * released. If the new name was taken between the check and the write, the
 * security rules reject the batch and nothing changes.
 */
export async function changeUsername(
  uid: string,
  currentUsername: string,
  rawNext: string
): Promise<string> {
  const next = normalizeUsername(rawNext);
  if (!USERNAME_PATTERN.test(next)) {
    throw new Error('Username must be 3-32 characters: a-z, 0-9 or underscore.');
  }
  const current = currentUsername.trim().toLowerCase();
  if (next === current) return next;

  const nextRef = doc(db, 'usernames', next);
  const path = `usernames/${next}`;
  try {
    const existingSnap = await getDoc(nextRef);
    if (existingSnap.exists()) {
      throw new Error(`Username @${next} is already taken. Please choose another.`);
    }
    const batch = writeBatch(db);
    batch.set(nextRef, { uid, username: next, createdAt: serverTimestamp() });
    batch.update(doc(db, 'users', uid), {
      username: next,
      updatedAt: serverTimestamp(),
    });
    if (current && USERNAME_PATTERN.test(current)) {
      batch.delete(doc(db, 'usernames', current));
    }
    await batch.commit();
    mirrorUserToDirectory(uid);
    return next;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  friendRequests: true,
  friendAccepts: true,
  newFollowers: true,
  messages: true,
  liveInvites: true,
  gifts: true,
  promotions: true,
};

export const LANGUAGE_OPTIONS: { code: LanguageCode; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'id', label: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
];

export function defaultUserSettings(uid: string): UserSettings {
  return {
    uid,
    language: 'en',
    notifications: { ...DEFAULT_NOTIFICATION_PREFS },
  };
}

function mapUserSettings(uid: string, data: DocumentData | undefined): UserSettings {
  if (!data) return defaultUserSettings(uid);
  const prefs = (data.notifications ?? {}) as Partial<NotificationPrefs>;
  const language = LANGUAGE_OPTIONS.some((o) => o.code === data.language)
    ? (data.language as LanguageCode)
    : 'en';
  return {
    uid,
    language,
    notifications: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...Object.fromEntries(
        Object.entries(prefs).map(([key, value]) => [key, value !== false])
      ),
    },
  };
}

export function subscribeUserSettings(
  uid: string,
  onSettings: (settings: UserSettings) => void
): Unsubscribe {
  return listenWithRetry(
    doc(db, 'userSettings', uid),
    (snap) => onSettings(mapUserSettings(uid, snap.exists() ? snap.data() : undefined)),
    () => onSettings(defaultUserSettings(uid))
  );
}

export async function saveUserSettings(
  uid: string,
  settings: Pick<UserSettings, 'language' | 'notifications'>
): Promise<void> {
  const path = `userSettings/${uid}`;
  try {
    await setDoc(doc(db, 'userSettings', uid), {
      uid,
      language: settings.language,
      notifications: { ...settings.notifications },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePresencePreference(
  uid: string,
  showPresence: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      showPresence,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeUserOnboarding(
  firebaseUser: User,
  input: {
    username: string;
    displayName: string;
    country: string;
    gender: GenderOption;
  }
): Promise<UserProfile> {
  const normalized = input.username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 32);

  if (normalized.length < 3) {
    throw new Error('Username must be at least 3 lowercase letters, numbers, or underscores.');
  }

  const usernameRef = doc(db, 'usernames', normalized);
  const existingUsername = await getDoc(usernameRef);
  if (existingUsername.exists()) {
    throw new Error(`Username @${normalized} is already taken. Please choose another.`);
  }

  const isBootstrappedSuperAgent =
    isSuperAgentBootstrapEmail(firebaseUser.email) && firebaseUser.emailVerified;
  const isAdminBoot =
    isAdminBootstrapEmail(firebaseUser.email) && firebaseUser.emailVerified;

  // Bootstrap admin / BD Agent accounts may always be provisioned; normal
  // signups stop at the 3,000-member directory cap.
  if (!isBootstrappedSuperAgent && !isAdminBoot) {
    await assertSignupCapacity();
  }

  const platformId = isAdminBoot
    ? ADMIN_PLATFORM_ID
    : isBootstrappedSuperAgent
    ? BD_AGENT_PLATFORM_ID
    : await nextUserPlatformId();
  const displayName = clampStr(
    input.displayName || firebaseUser.displayName || normalized,
    64
  );
  const country = clampStr(input.country || 'United States', 64);

  const batch = writeBatch(db);

  batch.set(usernameRef, {
    uid: firebaseUser.uid,
    username: normalized,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', firebaseUser.uid), {
    uid: firebaseUser.uid,
    platformId,
    username: normalized,
    displayName,
    bio: 'Connect • Stream • Chat • Enjoy',
    country,
    gender: input.gender,
    accountType: isBootstrappedSuperAgent ? 'BD Agent' : 'USER',
    avatarColor: '#6366F1',
    coverGradient: 'linear-gradient(135deg, #3B0764 0%, #1E3A8A 60%, #09090E 100%)',
    followersCount: 0,
    followingCount: 0,
    visitorsCount: 0,
    isOnline: true,
    showPresence: true,
    lastActiveLabel: 'Online',
    isNewCreator: true,
    isSuspended: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'userPrivate', firebaseUser.uid), {
    uid: firebaseUser.uid,
    email: clampStr(firebaseUser.email || 'unknown@addabuzz.live', 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'wallets', firebaseUser.uid), {
    uid: firebaseUser.uid,
    coinBalance: 500,
    diamondBalance: 120,
    tradingCoinBalance: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // The welcome audit ledger is a verified-only write in the rules. Unverified
  // users still get the profile + wallet; the ledger entries are skipped.
  if (firebaseUser.emailVerified) {
  const welcomeTxId = `tx_welcome_${firebaseUser.uid.slice(0, 16)}`;
  batch.set(
    doc(db, 'wallets', firebaseUser.uid, 'transactions', welcomeTxId),
    {
      transactionId: welcomeTxId,
      uid: firebaseUser.uid,
      currency: 'COIN',
      direction: 'CREDIT',
      amount: 500,
      reason: 'Welcome Community Grant (Coins)',
      counterparty: 'AddaBuzz Platform',
      idempotencyKey: `welcome_grant_coin_${firebaseUser.uid}`,
      createdAt: serverTimestamp(),
    }
  );

  const welcomeDiamondTxId = `tx_welcome_d_${firebaseUser.uid.slice(0, 16)}`;
  batch.set(
    doc(db, 'wallets', firebaseUser.uid, 'transactions', welcomeDiamondTxId),
    {
      transactionId: welcomeDiamondTxId,
      uid: firebaseUser.uid,
      currency: 'DIAMOND',
      direction: 'CREDIT',
      amount: 120,
      reason: 'Welcome Community Grant (Diamonds)',
      counterparty: 'AddaBuzz Platform',
      idempotencyKey: `welcome_grant_diamond_${firebaseUser.uid}`,
      createdAt: serverTimestamp(),
    }
  );
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }

  const created = await fetchUserProfile(firebaseUser.uid);
  if (!created) {
    throw new Error('Failed to load newly created profile.');
  }
  mirrorUserToDirectory(firebaseUser.uid);
  return created;
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName?: string;
    bio?: string;
    country?: string;
    gender?: GenderOption;
    showPresence?: boolean;
    avatarUrl?: string;
    coverUrl?: string;
    coverHeight?: number;
    avatarSize?: 'md' | 'lg' | 'xl';
    superAgentUid?: string;
    hostAgencyUid?: string;
    isHost?: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = clampStr(updates.displayName, 64);
    if (updates.bio !== undefined) payload.bio = clampStr(updates.bio, 300);
    if (updates.country !== undefined) payload.country = clampStr(updates.country, 64);
    if (updates.gender !== undefined) payload.gender = updates.gender;
    if (updates.showPresence !== undefined) payload.showPresence = updates.showPresence;
    if (updates.avatarUrl !== undefined) payload.avatarUrl = updates.avatarUrl;
    if (updates.coverUrl !== undefined) payload.coverUrl = updates.coverUrl;
    if (updates.coverHeight !== undefined) {
      payload.coverHeight = Math.max(112, Math.min(240, Math.round(updates.coverHeight)));
    }
    if (updates.avatarSize !== undefined) {
      payload.avatarSize = ['md', 'lg', 'xl'].includes(updates.avatarSize)
        ? updates.avatarSize
        : 'xl';
    }

    if (updates.superAgentUid !== undefined) {
      const agentUid = updates.superAgentUid.trim();
      const lockRef = doc(db, 'hostAssignments', uid);
      const memberRef = doc(db, 'agencyMembers', `${agentUid}_${uid}`);
      let lockMemberType = 'HOST';
      // The signed-in user's own public fields, used for the member record.
      const selfUserSnap = await getDoc(doc(db, 'users', uid));
      const selfData = selfUserSnap.exists() ? selfUserSnap.data() : {};
      const currentUserPlatformId = String(selfData.platformId ?? uid).trim() || uid;
      const currentUserUsername = String(selfData.username ?? uid).trim() || uid;
      const currentUserDisplayName = String(selfData.displayName ?? currentUserUsername).trim() || currentUserUsername;
      if (!agentUid) {
        payload.superAgentUid = '';
        payload.hostAgencyUid = '';
        payload.isHost = false;
      } else {
        if (agentUid === uid) throw new Error('You cannot add yourself as your agent.');
        if (String(selfData.accountType ?? '') !== 'USER') {
          throw new Error('Only User accounts can bind to an agency as a Host.');
        }
        const agentProfile = await fetchUserProfile(agentUid);
        // A User can join an SP or Agent as a Host.
        const eligible = Boolean(agentProfile && isEligibleHostAgency(agentProfile.accountType));
        if (!agentProfile || !eligible) {
          throw new Error('This user is not an SP or Agent.');
        }
        // Entering the ID makes THIS user a Host of that agency.
        payload.superAgentUid = agentUid;
        payload.hostAgencyUid = agentUid;
        payload.isHost = true;
        lockMemberType = 'HOST';
      }

      // Residue cleanup: a lock that points elsewhere while this host is
      // unbound comes from an interrupted release. Release it in its own
      // transaction first - rules must see a pure delete (a delete+recreate
      // in one transaction would look like a forbidden update).
      if (agentUid) {
        const [preLock, preProfile] = await Promise.all([
          getDoc(lockRef),
          getDoc(doc(db, 'users', uid)),
        ]);
        const preLockAgency = preLock.exists() ? String(preLock.data().agencyUid ?? '') : '';
        const preCurrentAgency =
          String(preProfile.data()?.superAgentUid ?? '') ||
          String(preProfile.data()?.hostAgencyUid ?? '');
        if (preLockAgency && preLockAgency !== agentUid && !preCurrentAgency) {
          const staleMemberRef = doc(db, 'agencyMembers', `${preLockAgency}_${uid}`);
          await runTransaction(db, async (tx) => {
            const [lockNow, memberNow] = await Promise.all([
              tx.get(lockRef),
              tx.get(staleMemberRef),
            ]);
            if (!lockNow.exists() || String(lockNow.data().agencyUid ?? '') !== preLockAgency) {
              return;
            }
            tx.delete(lockRef);
            if (memberNow.exists()) tx.delete(staleMemberRef);
          });
        }
      }

      // The Host <-> agency lock and the agency member record are written in
      // the SAME transaction as the profile, so the rules can verify that a
      // second agency never takes over this host.
      await runTransaction(db, async (tx) => {
        const [lockSnap, profileSnap] = await Promise.all([
          tx.get(lockRef),
          tx.get(doc(db, 'users', uid)),
        ]);
        const profile = profileSnap.data() || {};
        const currentAgency =
          String(profile.superAgentUid ?? '') || String(profile.hostAgencyUid ?? '');
        const lockAgency = lockSnap.exists() ? String(lockSnap.data().agencyUid ?? '') : '';

        if (agentUid) {
          if (currentAgency && currentAgency !== agentUid) {
            throw new Error(
              `You are already bound to another agency (${currentAgency}). ` +
                'Remove the current binding from My Agency first.'
            );
          }
          if (lockAgency && lockAgency !== agentUid) {
            throw new Error(
              `This host is already assigned to another agency (${lockAgency}). ` +
                'Remove the current binding from My Agency first.'
            );
          }

          tx.update(doc(db, 'users', uid), payload);
          // Create the lock only when missing. An existing matching lock is
          // left untouched: its rules allow updates only from the owning
          // agency, not from the host.
          if (!lockSnap.exists()) {
            tx.set(lockRef, {
              hostUid: uid,
              agencyUid: agentUid,
              memberType: lockMemberType,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          // Keep the agency roster in sync so SP/Agent tracking works. A full
          // overwrite (not merge) keeps createdAt fresh when a leftover doc
          // from an interrupted release already exists.
          tx.set(memberRef, {
            id: `${agentUid}_${uid}`,
            superAgentUid: agentUid,
            memberUid: uid,
            memberPlatformId: currentUserPlatformId,
            memberUsername: currentUserUsername,
            memberDisplayName: currentUserDisplayName,
            memberType: 'HOST',
            commissionRate: 0.1,
            createdAt: serverTimestamp(),
            createdAtMillis: Date.now(),
          });
        } else {
          const memberDeleteRef = currentAgency
            ? doc(db, 'agencyMembers', `${currentAgency}_${uid}`)
            : null;
          // Read before any write: deleting a missing doc is denied by rules.
          const memberDeleteSnap = memberDeleteRef
            ? await tx.get(memberDeleteRef)
            : null;
          tx.update(doc(db, 'users', uid), payload);
          if (lockSnap.exists()) tx.delete(lockRef);
          if (memberDeleteRef && memberDeleteSnap && memberDeleteSnap.exists()) {
            tx.delete(memberDeleteRef);
          }
        }
      });
      mirrorUserToDirectory(uid);
      return;
    }
    await updateDoc(doc(db, 'users', uid), payload);
    mirrorUserToDirectory(uid);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('You cannot add yourself') ||
        error.message.startsWith('This user is not') ||
        error.message.startsWith('Only User accounts') ||
        error.message.startsWith('You are already bound') ||
        error.message.startsWith('This host is already assigned'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserCosmetics(
  uid: string,
  cosmetics: {
    frameId?: string;
    nameFrameId?: string;
    ownedFrameIds?: string[];
    ownedNameFrameIds?: string[];
  }
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (cosmetics.frameId !== undefined) payload.frameId = clampStr(cosmetics.frameId, 48);
  if (cosmetics.nameFrameId !== undefined)
    payload.nameFrameId = clampStr(cosmetics.nameFrameId, 48);
  if (cosmetics.ownedFrameIds !== undefined)
    payload.ownedFrameIds = cosmetics.ownedFrameIds
      .filter((id) => typeof id === 'string' && id)
      .slice(0, 200)
      .map((id) => clampStr(id, 48));
  if (cosmetics.ownedNameFrameIds !== undefined)
    payload.ownedNameFrameIds = cosmetics.ownedNameFrameIds
      .filter((id) => typeof id === 'string' && id)
      .slice(0, 200)
      .map((id) => clampStr(id, 48));
  try {
    await updateDoc(doc(db, 'users', uid), payload);
    mirrorUserToDirectory(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveCoverImage(uid: string, dataUrl: string): Promise<void> {
  const path = `userCovers/${uid}`;
  try {
    await setDoc(doc(db, 'userCovers', uid), {
      uid,
      dataUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCoverImage(uid: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'userCovers', uid));
    const dataUrl = snap.exists() ? snap.data().dataUrl : null;
    return typeof dataUrl === 'string' && dataUrl ? dataUrl : null;
  } catch {
    return null;
  }
}

export function subscribeFollowerUids(
  uid: string,
  onUids: (uids: string[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'follows'), where('targetUid', '==', uid), limit(100)),
    (snap) => onUids(snap.docs.map((d) => String(d.data().followerUid))),
    (error) => handleFirestoreError(error, OperationType.LIST, 'follows')
  );
}

export function subscribeVisitorUids(
  ownerUid: string,
  onUids: (uids: string[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(
      collection(db, 'profileVisits', ownerUid, 'visitors'),
      orderBy('visitedAt', 'desc'),
      limit(50)
    ),
    (snap) => onUids(snap.docs.map((d) => String(d.data().visitorUid))),
    () => onUids([])
  );
}

export async function incrementProfileVisitors(uid: string, visitorUid?: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    visitorsCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  if (visitorUid && visitorUid !== uid) {
    await setDoc(doc(db, 'profileVisits', uid, 'visitors', visitorUid), {
      visitorUid,
      visitedAt: serverTimestamp(),
    });
  }
}

export async function heartbeatLiveRoom(roomId: string): Promise<void> {
  await updateDoc(doc(db, 'liveRooms', roomId), { updatedAt: serverTimestamp() });
}

function mapUserProfileDoc(d: DocumentData): UserProfile {
  return {
    uid: String(d.uid),
    platformId: String(d.platformId),
    username: String(d.username),
    displayName: String(d.displayName),
    bio: String(d.bio ?? ''),
    country: String(d.country ?? 'USA'),
    gender: (d.gender as GenderOption) ?? 'Prefer not to say',
    accountType: d.accountType,
    avatarColor: String(d.avatarColor ?? '#6366F1'),
    coverGradient: String(
      d.coverGradient ?? 'linear-gradient(135deg, #2E1065 0%, #1E3A8A 100%)'
    ),
    avatarUrl: d.avatarUrl ? String(d.avatarUrl) : undefined,
    coverUrl: d.coverUrl ? String(d.coverUrl) : undefined,
    followersCount: Number(d.followersCount ?? 0),
    followingCount: Number(d.followingCount ?? 0),
    visitorsCount: Number(d.visitorsCount ?? 0),
    isOnline: Boolean(d.isOnline ?? false),
    showPresence: Boolean(d.showPresence ?? true),
    lastActiveLabel: String(d.lastActiveLabel ?? 'Active'),
    isNewCreator: Boolean(d.isNewCreator ?? false),
    isSuspended: Boolean(d.isSuspended ?? false),
    frameId: d.frameId ? String(d.frameId) : undefined,
    giftedCoins: Number(d.giftedCoins ?? 0) || undefined,
    nameFrameId: d.nameFrameId ? String(d.nameFrameId) : undefined,
  };
}

export function subscribePublicUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users'),
    where('isSuspended', '==', false),
    limit(60)
  );
  return listenWithRetry(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((docSnap) => mapUserProfileDoc(docSnap.data())));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

/**
 * Full agency roster (BD Agents, Super Agents, Agents) for withdrawal
 * target pickers — NOT capped at the public directory's 60-user slice.
 * Both filters are equality-type, so no composite index is required.
 */
export function subscribeAgencyAccounts(
  onData: (agents: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users'),
    where('accountType', 'in', ['AGENT', 'SP', 'BD Agent']),
    where('isSuspended', '==', false),
    limit(500)
  );
  return listenWithRetry(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((docSnap) => mapUserProfileDoc(docSnap.data()))
        .sort((a, b) => {
          const rank = (u: UserProfile) =>
            isBdAgentProfile(u) ? 0 : u.accountType === 'SP' ? 1 : 2;
          return (
            rank(a) - rank(b) || a.displayName.localeCompare(b.displayName)
          );
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function mapLiveRoomDoc(roomId: string, d: DocumentData): LiveRoom {
  const createdAtMs =
    d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
  const durationSeconds = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
  const seatCount = normalizeSeatCount(d.seatCount);
  return {
    roomId: String(d.roomId ?? roomId),
    title: String(d.title ?? 'Live room'),
    description: String(d.description ?? ''),
    category: d.category,
    mode: d.mode,
    hostUid: String(d.hostUid),
    status: d.status === 'ENDED' ? 'ENDED' : 'LIVE',
    thumbnailUrl: d.thumbnailUrl ? String(d.thumbnailUrl) : undefined,
    fallbackGradient: String(
      d.fallbackGradient ?? 'linear-gradient(135deg, #3B0764 0%, #1D4ED8 100%)'
    ),
    viewerCount: Number(d.viewerCount ?? 1),
    startedAtLabel:
      durationSeconds < 60 ? 'Just started' : `${Math.floor(durationSeconds / 60)}m live`,
    durationSeconds,
    lastHeartbeatMs:
      d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : createdAtMs,
    isFeatured: Boolean(d.isFeatured ?? false),
    isPrivateFollowersOnly: Boolean(d.isPrivateFollowersOnly ?? false),
    allowGuestRequests: d.allowGuestRequests !== false,
    allowViewerComments: d.allowViewerComments !== false,
    allowGifts: d.allowGifts !== false,
    hostApprovalForGuests: Boolean(d.hostApprovalForGuests),
    seatCount,
    seats: Array.from({ length: seatCount }, (_, idx) => ({
      seatNumber: idx + 1,
      status: 'AVAILABLE' as const,
    })),
    joinRequests: [],
    comments: [],
  };
}

export function subscribeLiveRooms(
  onData: (rooms: LiveRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'liveRooms'),
    where('status', '==', 'LIVE'),
    where('isPrivateFollowersOnly', '==', false),
    limit(40)
  );
  return listenWithRetry(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((docSnap) => mapLiveRoomDoc(docSnap.id, docSnap.data())));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'liveRooms');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

// Single-doc subscription so hosts can stay inside their own followers-only
// room (excluded from the public Discover query) and shared room links resolve
// even when the room is not in the first page of the list query.
export function subscribeLiveRoomDoc(
  roomId: string,
  onData: (room: LiveRoom | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'liveRooms', roomId),
    (snap) => {
      onData(snap.exists() ? mapLiveRoomDoc(snap.id, snap.data()) : null);
    },
    () => onData(null)
  );
}

export function subscribeRoomDetails(
  roomId: string,
  callbacks: {
    onSeats: (seats: GuestSeat[]) => void;
    onJoinRequests: (requests: JoinRequest[]) => void;
    onMessages: (comments: RoomComment[]) => void;
  },
  seatCount = 8
): () => void {
  const capacity = normalizeSeatCount(seatCount);
  const seatsQ = query(
    collection(db, 'liveRooms', roomId, 'seats'),
    where('seatNumber', '>=', 1),
    where('seatNumber', '<=', capacity)
  );
  const unsubSeats = listenWithRetry(
    seatsQ,
    (snap) => {
      const seatMap = new Map<number, GuestSeat>();
      snap.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const num = Number(d.seatNumber);
        seatMap.set(num, {
          seatNumber: num,
          status: d.status,
          occupantUid: d.occupantUid,
          occupantName: d.occupantName,
          occupantUsername: d.occupantUsername,
          occupantAvatarColor: d.occupantAvatarColor,
          occupantFrameId: d.occupantFrameId,
          isLocked: Boolean(d.isLocked ?? false),
          isMuted: Boolean(d.isMuted ?? false),
          isSpeaking: Boolean(d.isSpeaking ?? false),
        });
      });
      const ordered = Array.from({ length: capacity }, (_, idx) => {
        const num = idx + 1;
        return seatMap.get(num) ?? { seatNumber: num, status: 'AVAILABLE' as const };
      });
      callbacks.onSeats(ordered);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/seats`)
  );

  const reqQ = query(
    collection(db, 'liveRooms', roomId, 'joinRequests'),
    where('roomId', '==', roomId),
    limit(30)
  );
  const unsubRequests = auth.currentUser
    ? listenWithRetry(
        reqQ,
        (snap) => {
          const reqs: JoinRequest[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              requestId: String(d.requestId),
              uid: String(d.uid),
              username: String(d.username),
              displayName: String(d.displayName),
              avatarColor: String(d.avatarColor ?? '#6366F1'),
              frameId: d.frameId ? String(d.frameId) : undefined,
    giftedCoins: Number(d.giftedCoins ?? 0) || undefined,
              preferredSeatNumber:
                typeof d.preferredSeatNumber === 'number'
                  ? d.preferredSeatNumber
                  : undefined,
              createdAtLabel: formatTimestamp(d.createdAt),
            };
          });
          callbacks.onJoinRequests(reqs);
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/joinRequests`)
      )
    : () => {};

  const msgQ = query(
    collection(db, 'liveRooms', roomId, 'messages'),
    where('roomId', '==', roomId),
    limit(50)
  );
  const unsubMessages = listenWithRetry(
    msgQ,
    (snap) => {
      const msgs = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const sortMs =
            d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
          return {
            sortMs,
            item: {
              id: String(d.id),
              uid: String(d.uid),
              username: String(d.username),
              displayName: String(d.displayName),
              accountType: d.accountType,
              text: String(d.text),
              timestampLabel: formatTimestamp(d.createdAt),
              level:
                d.level !== undefined && Number.isFinite(Number(d.level)) && Number(d.level) > 0
                  ? Math.floor(Number(d.level))
                  : undefined,
              kind: d.kind === 'join' || d.kind === 'system' || d.kind === 'chat' ? d.kind : undefined,
              isGiftEvent: Boolean(d.isGiftEvent ?? false),
              giftId: d.giftId,
              giftName: d.giftName,
              giftCurrency: d.giftCurrency,
              giftAmount: d.giftAmount,
              giftRecipientUid: d.giftRecipientUid
                ? String(d.giftRecipientUid)
                : undefined,
              giftRecipientName: d.giftRecipientName
                ? String(d.giftRecipientName)
                : undefined,
              giftRecipientDiamonds:
                typeof d.giftRecipientDiamonds === 'number'
                  ? Number(d.giftRecipientDiamonds)
                  : undefined,
            } as RoomComment,
          };
        })
        .sort((a, b) => a.sortMs - b.sortMs)
        .map((x) => x.item);
      callbacks.onMessages(msgs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/messages`)
  );

  return () => {
    unsubSeats();
    unsubRequests();
    unsubMessages();
  };
}

/** The caller's own LIVE room (public or private), if any - one per host. */
export async function findMyLiveRoomDoc(uid: string): Promise<string | null> {
  if (!uid) return null;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'liveRooms'),
        where('hostUid', '==', uid),
        where('status', '==', 'LIVE'),
        limit(10)
      )
    );
    // Same liveness rule as Home: a stale room without a recent heartbeat
    // must not block the host forever.
    const HEARTBEAT_WINDOW_MS = 5 * 60 * 1000;
    const now = Date.now();
    const fresh = snap.docs.find((d) => {
      const ms = d.data().updatedAt?.toMillis?.();
      return typeof ms === 'number' && now - ms < HEARTBEAT_WINDOW_MS;
    });
    return fresh ? fresh.id : null;
  } catch {
    // Index/offline failure: the guard simply does not apply this time.
    return null;
  }
}

export async function createLiveRoomDoc(
  host: UserProfile,
  payload: CreateLiveRoomPayload
): Promise<string> {
  const roomId = `room_${Date.now()}_${host.uid.slice(0, 6)}`;
  const batch = writeBatch(db);
  const seatCount = normalizeSeatCount(payload.seatCount);

  batch.set(doc(db, 'liveRooms', roomId), {
    roomId,
    hostUid: host.uid,
    title: clampStr(payload.title, 120),
    description: clampStr(payload.description, 400),
    category: payload.category,
    mode: payload.mode,
    seatCount,
    status: 'LIVE',
    viewerCount: 1,
    isPrivateFollowersOnly: payload.isPrivateFollowersOnly,
    allowGuestRequests: payload.allowGuestRequests,
    allowViewerComments: payload.allowViewerComments,
    allowGifts: payload.allowGifts,
    hostApprovalForGuests: payload.hostApprovalForGuests,
    isFeatured: false,
    fallbackGradient: 'linear-gradient(135deg, #3B0764 0%, #1E3A8A 100%)',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (let i = 1; i <= seatCount; i++) {
    batch.set(doc(db, 'liveRooms', roomId, 'seats', `seat_${i}`), {
      seatNumber: i,
      status: 'AVAILABLE',
      isLocked: false,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveRooms/${roomId}`);
  }

  return roomId;
}

/** Fields the host may change while a room is live. */
export interface RoomSettingsUpdate {
  isPrivateFollowersOnly?: boolean;
  mode?: RoomMode;
  seatCount?: number;
  allowGuestRequests?: boolean;
  allowViewerComments?: boolean;
  allowGifts?: boolean;
  hostApprovalForGuests?: boolean;
}

/** Persist live-room settings. Only the room host (or a platform admin) may
 *  call this. Seat-capacity changes add/remove the matching seat documents. */
export async function updateRoomSettingsDoc(
  roomId: string,
  actor: UserProfile,
  updates: RoomSettingsUpdate
): Promise<void> {
  const path = `liveRooms/${roomId}`;
  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'liveRooms', roomId);
      const snap = await tx.get(roomRef);
      if (!snap.exists()) throw new Error('Room not found.');
      const data = snap.data()!;
      const isAdmin =
        isAdminBootstrapEmail(auth.currentUser?.email) &&
        auth.currentUser?.emailVerified === true;
      if (data.hostUid !== actor.uid && !isAdmin) {
        throw new Error('Only the host can change room settings.');
      }
      if (data.status !== 'LIVE' && !isAdmin) {
        throw new Error('Only live rooms can be changed.');
      }

      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (updates.isPrivateFollowersOnly !== undefined) {
        patch.isPrivateFollowersOnly = Boolean(updates.isPrivateFollowersOnly);
      }
      if (updates.mode !== undefined) {
        patch.mode = updates.mode;
      }
      if (updates.allowGuestRequests !== undefined) {
        patch.allowGuestRequests = Boolean(updates.allowGuestRequests);
      }
      if (updates.allowViewerComments !== undefined) {
        patch.allowViewerComments = Boolean(updates.allowViewerComments);
      }
      if (updates.allowGifts !== undefined) {
        patch.allowGifts = Boolean(updates.allowGifts);
      }
      if (updates.hostApprovalForGuests !== undefined) {
        patch.hostApprovalForGuests = Boolean(updates.hostApprovalForGuests);
      }

      if (updates.seatCount !== undefined) {
        const next = normalizeSeatCount(updates.seatCount);
        const current = normalizeSeatCount(data.seatCount);
        if (next !== current) {
          if (next > current) {
            for (let i = current + 1; i <= next; i += 1) {
              tx.set(doc(db, 'liveRooms', roomId, 'seats', `seat_${i}`), {
                seatNumber: i,
                status: 'AVAILABLE',
                isLocked: false,
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            const removeSnaps = await Promise.all(
              Array.from({ length: current - next }, (_, idx) =>
                tx.get(doc(db, 'liveRooms', roomId, 'seats', `seat_${next + idx + 1}`))
              )
            );
            if (
              removeSnaps.some(
                (s) =>
                  s.exists() &&
                  (s.data().status === 'OCCUPIED' || s.data().status === 'REQUESTED')
              )
            ) {
              throw new Error('Remove guests from the extra seats before reducing capacity.');
            }
            removeSnaps.forEach((s, idx) => {
              if (s.exists()) tx.delete(s.ref);
            });
          }
          patch.seatCount = next;
        }
      }

      tx.update(roomRef, patch);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('Room not') ||
        error.message.startsWith('Only the host') ||
        error.message.startsWith('Only live rooms') ||
        error.message.startsWith('14/20 seat') ||
        error.message.startsWith('Remove guests'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endLiveRoomDoc(roomId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'liveRooms', roomId);
      await endLiveRoomInTx({
        getRoom: async () => {
          const snap = await tx.get(roomRef);
          return { exists: snap.exists(), data: snap.data() };
        },
        getSeat: async (seatNumber) => {
          const seatRef = doc(db, 'liveRooms', roomId, 'seats', `seat_${seatNumber}`);
          const snap = await tx.get(seatRef);
          return { exists: snap.exists(), ref: snap.ref };
        },
        updateRoom: (payload) => tx.update(roomRef, payload),
        updateSeat: (ref, payload) => tx.update(ref, payload),
        timestamp: () => serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveRooms/${roomId}`);
    throw error;
  }
}

export async function postRoomMessageDoc(
  roomId: string,
  sender: UserProfile,
  text: string,
  meta?: { level?: number; kind?: RoomCommentKind }
): Promise<void> {
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `liveRooms/${roomId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'liveRooms', roomId, 'messages', msgId), {
      id: msgId,
      roomId,
      uid: sender.uid,
      username: clampStr(sender.username, 32),
      displayName: clampStr(sender.displayName, 64),
      accountType: sender.accountType,
      text: clampStr(text, 400),
      ...(meta?.level && Number.isFinite(meta.level) ? { level: Math.max(1, Math.floor(meta.level)) } : {}),
      ...(meta?.kind ? { kind: meta.kind } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** System / game-win broadcast visible to the whole room. */
export async function postRoomSystemMessageDoc(roomId: string, text: string): Promise<void> {
  const msgId = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `liveRooms/${roomId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'liveRooms', roomId, 'messages', msgId), {
      id: msgId,
      roomId,
      uid: 'system',
      username: 'system',
      displayName: 'System',
      accountType: 'USER',
      text: clampStr(text, 400),
      kind: 'system',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRoomMessageDoc(
  roomId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'liveRooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `liveRooms/${roomId}/messages/${messageId}`
    );
  }
}

// Room moderators are granted by the host (or an admin) and can mute/remove
// guests and delete chat messages. The list is public to signed-in readers so
// every client can show the shield badge consistently.
export function subscribeRoomModerators(
  roomId: string,
  onData: (moderators: RoomModerator[]) => void
): Unsubscribe {
  return listenWithRetry(
    collection(db, 'liveRooms', roomId, 'moderators'),
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: String(d.uid ?? docSnap.id),
            username: String(d.username ?? ''),
            displayName: String(d.displayName ?? ''),
            addedBy: String(d.addedBy ?? ''),
          } satisfies RoomModerator;
        })
      );
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/moderators`)
  );
}

export async function addRoomModeratorDoc(
  roomId: string,
  actor: UserProfile,
  target: Pick<UserProfile, 'uid' | 'username' | 'displayName'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'liveRooms', roomId, 'moderators', target.uid), {
      uid: target.uid,
      username: clampStr(target.username, 32),
      displayName: clampStr(target.displayName, 64),
      addedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `liveRooms/${roomId}/moderators/${target.uid}`
    );
  }
}

export async function removeRoomModeratorDoc(
  roomId: string,
  uid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'liveRooms', roomId, 'moderators', uid));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `liveRooms/${roomId}/moderators/${uid}`
    );
  }
}

export interface SeatActor {
  uid: string;
  /** True when the acting account is a platform admin (bootstrap email). */
  isAdmin?: boolean;
}

// Room controllers (host, appointed moderator, platform admin) may act on
// seats directly; everyone else must go through the join-request flow.
async function isRoomControllerInTx(
  tx: Transaction,
  roomId: string,
  roomData: DocumentData,
  actor: SeatActor
): Promise<boolean> {
  if (actor.isAdmin) return true;
  if (roomData.hostUid === actor.uid) return true;
  const modSnap = await tx.get(doc(db, 'liveRooms', roomId, 'moderators', actor.uid));
  return modSnap.exists();
}

export async function requestRoomSeatDoc(
  roomId: string,
  user: UserProfile,
  seatNumber: number,
  opts?: { isAdmin?: boolean }
): Promise<'joined' | 'requested'> {
  const reqId = `req_${user.uid.slice(0, 12)}_${seatNumber}`;
  const seatRef = doc(db, 'liveRooms', roomId, 'seats', `seat_${seatNumber}`);
  const reqRef = doc(db, 'liveRooms', roomId, 'joinRequests', reqId);
  const actor: SeatActor = { uid: user.uid, isAdmin: opts?.isAdmin };

  try {
    return await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(doc(db, 'liveRooms', roomId));
      if (!roomSnap.exists()) throw new Error('This room is no longer available.');
      const roomData = roomSnap.data()!;
      if (roomData.status !== 'LIVE') throw new Error('This live room has ended.');
      const seatSnap = await tx.get(seatRef);
      if (!seatSnap.exists()) throw new Error('Seat not found.');
      const seatData = seatSnap.data()!;

      // The host already has their own stage seat (Seat 1). Guest seats are
      // for viewers only.
      if (String(roomData.hostUid) === user.uid) {
        throw new Error('You are the host — you are already on stage in Seat 1.');
      }

      // One seat per person: block accounts that already sit on stage or
      // already have a pending request for another seat.
      const capacity = normalizeSeatCount(roomData.seatCount);
      const seatSnaps = await Promise.all(
        Array.from({ length: capacity }, (_, idx) =>
          tx.get(doc(db, 'liveRooms', roomId, 'seats', `seat_${idx + 1}`))
        )
      );
      const myOccupiedSeat = seatSnaps.find(
        (s) =>
          s.exists() &&
          s.data().status === 'OCCUPIED' &&
          s.data().occupantUid === user.uid
      );
      if (myOccupiedSeat) {
        throw new Error(
          `You are already on stage in Seat ${Number(myOccupiedSeat.data()!.seatNumber)}.`
        );
      }
      const myReqPrefix = `req_${user.uid.slice(0, 12)}_`;
      for (const pending of seatSnaps) {
        if (!pending.exists() || pending.data().status !== 'REQUESTED') continue;
        const pendingNum = Number(pending.data()!.seatNumber);
        const myPending = await tx.get(
          doc(db, 'liveRooms', roomId, 'joinRequests', `${myReqPrefix}${pendingNum}`)
        );
        if (myPending.exists()) {
          throw new Error(`You already have a pending request for Seat ${pendingNum}.`);
        }
      }

      // Hosts, moderators and admins take seats directly — they never need
      // to request or self-approve. The seat still must be empty and unlocked.
      if (await isRoomControllerInTx(tx, roomId, roomData, actor)) {
        if (seatData.status === 'LOCKED' || seatData.isLocked === true) {
          throw new Error(`Seat ${seatNumber} is locked. Unlock it first.`);
        }
        if (seatData.status !== 'AVAILABLE') {
          throw new Error(`Seat ${seatNumber} is not available right now.`);
        }
        tx.update(seatRef, {
          status: 'OCCUPIED',
          occupantUid: user.uid,
          occupantName: clampStr(user.displayName, 64),
          occupantUsername: clampStr(user.username, 32),
          occupantAvatarColor: clampStr(user.avatarColor, 24),
          occupantFrameId: clampStr(user.frameId ?? 'none', 48),
          isMuted: false,
          isSpeaking: true,
          updatedAt: serverTimestamp(),
        });
        return 'joined' as const;
      }

      if (roomData.allowGuestRequests === false) {
        throw new Error('The host has turned off guest seat requests.');
      }
      if (seatData.status !== 'AVAILABLE' || seatData.isLocked === true) {
        throw new Error(`Seat ${seatNumber} is no longer available.`);
      }

      // With host approval disabled the guest joins immediately; no join
      // request is created and no moderator action is needed.
      if (roomData.hostApprovalForGuests === false) {
        tx.update(seatRef, {
          status: 'OCCUPIED',
          occupantUid: user.uid,
          occupantName: clampStr(user.displayName, 64),
          occupantUsername: clampStr(user.username, 32),
          occupantAvatarColor: clampStr(user.avatarColor, 24),
          occupantFrameId: clampStr(user.frameId ?? 'none', 48),
          isMuted: false,
          isSpeaking: true,
          updatedAt: serverTimestamp(),
        });
        return 'joined' as const;
      }

      tx.update(seatRef, {
        status: 'REQUESTED',
        updatedAt: serverTimestamp(),
      });
      tx.set(reqRef, {
        requestId: reqId,
        roomId,
        uid: user.uid,
        username: clampStr(user.username, 32),
        displayName: clampStr(user.displayName, 64),
        avatarColor: clampStr(user.avatarColor, 24),
        frameId: clampStr(user.frameId ?? 'none', 48),
        preferredSeatNumber: seatNumber,
        createdAt: serverTimestamp(),
      });
      return 'requested' as const;
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `liveRooms/${roomId}/seats/seat_${seatNumber}`
    );
  }
}

export async function approveJoinRequestDoc(
  roomId: string,
  request: JoinRequest,
  actor: SeatActor
): Promise<number> {
  const reqRef = doc(db, 'liveRooms', roomId, 'joinRequests', request.requestId);
  try {
    return await runTransaction(db, async (tx) => {
      if (request.uid === actor.uid) {
        throw new Error(
          'You cannot approve your own seat request. Ask another host, moderator or admin.'
        );
      }
      const roomSnap = await tx.get(doc(db, 'liveRooms', roomId));
      if (!roomSnap.exists()) throw new Error('Room not found.');
      const roomData = roomSnap.data()!;
      if (roomData.status !== 'LIVE') throw new Error('This live room has ended.');
      if (!(await isRoomControllerInTx(tx, roomId, roomData, actor))) {
        throw new Error('Only the host, moderators or an admin can approve seat requests.');
      }
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('This seat request is no longer pending.');
      }
      if (String(reqSnap.data().uid) !== request.uid) {
        throw new Error('Seat request details changed. Refresh and try again.');
      }
      const capacity = normalizeSeatCount(roomData.seatCount);
      const seatSnaps = await Promise.all(
        Array.from({ length: capacity }, (_, idx) =>
          tx.get(doc(db, 'liveRooms', roomId, 'seats', `seat_${idx + 1}`))
        )
      );
      const occupiedCount = seatSnaps.filter(
        (s) => s.exists() && s.data().status === 'OCCUPIED'
      ).length;
      if (occupiedCount >= capacity) {
        throw new Error(`Maximum ${capacity} guest seats are already occupied.`);
      }
      const alreadySeated = seatSnaps.find(
        (s) =>
          s.exists() &&
          s.data().status === 'OCCUPIED' &&
          s.data().occupantUid === request.uid
      );
      if (alreadySeated) {
        throw new Error(
          `@${request.username} is already on stage in Seat ${Number(
            alreadySeated.data()!.seatNumber
          )}.`
        );
      }

      const preferred = seatSnaps.find(
        (s) =>
          s.exists() &&
          s.data().isLocked !== true &&
          s.data().seatNumber === request.preferredSeatNumber &&
          (s.data().status === 'AVAILABLE' || s.data().status === 'REQUESTED')
      );
      const fallback = seatSnaps.find(
        (s) => s.exists() && s.data().isLocked !== true && s.data().status === 'AVAILABLE'
      );
      const target = preferred ?? fallback;
      if (!target) {
        throw new Error('No unlocked guest seats available.');
      }
      const seatNum = Number(target.data()!.seatNumber);
      tx.update(target.ref, {
        status: 'OCCUPIED',
        occupantUid: request.uid,
        occupantName: clampStr(request.displayName, 64),
        occupantUsername: clampStr(request.username, 32),
        occupantAvatarColor: clampStr(request.avatarColor, 24),
        occupantFrameId: clampStr(request.frameId ?? 'none', 48),
        isMuted: false,
        isSpeaking: true,
        updatedAt: serverTimestamp(),
      });
      tx.delete(reqRef);
      return seatNum;
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `liveRooms/${roomId}/joinRequests/${request.requestId}`
    );
  }
}

export async function rejectJoinRequestDoc(
  roomId: string,
  request: JoinRequest,
  actor: SeatActor
): Promise<void> {
  const reqRef = doc(db, 'liveRooms', roomId, 'joinRequests', request.requestId);
  try {
    await runTransaction(db, async (tx) => {
      // The requester may withdraw their own request; otherwise only room
      // controllers can reject someone else's request.
      if (request.uid !== actor.uid) {
        const roomSnap = await tx.get(doc(db, 'liveRooms', roomId));
        if (!roomSnap.exists()) throw new Error('Room not found.');
        if (!(await isRoomControllerInTx(tx, roomId, roomSnap.data()!, actor))) {
          throw new Error(
            'Only the host, moderators or an admin can reject seat requests.'
          );
        }
      }
      if (request.preferredSeatNumber) {
        const seatRef = doc(
          db,
          'liveRooms',
          roomId,
          'seats',
          `seat_${request.preferredSeatNumber}`
        );
        const seatSnap = await tx.get(seatRef);
        if (seatSnap.exists() && seatSnap.data().status === 'REQUESTED') {
          tx.update(seatRef, {
            status: seatSnap.data().isLocked === true ? 'LOCKED' : 'AVAILABLE',
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.delete(reqRef);
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `liveRooms/${roomId}/joinRequests/${request.requestId}`
    );
  }
}

export async function leaveRoomSeatDoc(
  roomId: string,
  seatNumber: number
): Promise<void> {
  const path = `liveRooms/${roomId}/seats/seat_${seatNumber}`;
  const seatRef = doc(db, 'liveRooms', roomId, 'seats', `seat_${seatNumber}`);
  try {
    await runTransaction(db, async (tx) => {
      const seatSnap = await tx.get(seatRef);
      if (!seatSnap.exists()) return;
      const locked = seatSnap.data().isLocked === true || seatSnap.data().status === 'LOCKED';
      tx.update(seatRef, {
        status: locked ? 'LOCKED' : 'AVAILABLE',
        occupantUid: '',
        occupantName: '',
        occupantUsername: '',
        occupantAvatarColor: '#6366F1',
        occupantFrameId: '',
        isMuted: false,
        isSpeaking: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustRoomViewerCountDoc(
  roomId: string,
  delta: 1 | -1
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const roomRef = doc(db, 'liveRooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.status !== 'LIVE') return;
      // viewerCount is seeded with 1 for the host; the host's own join must not add another.
      if (delta === 1 && data.hostUid === auth.currentUser?.uid) return;
      const current = Number(data.viewerCount ?? 1);
      const next = delta === 1 ? current + 1 : Math.max(1, current - 1);
      if (next !== current) {
        tx.update(roomRef, {
          viewerCount: next,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch {
    // Non-critical presence metric
  }
}

// Real connected viewers: every viewer keeps one signaling doc in rtc/{uid}
// while they are receiving the stream, so the host can list who is watching.
export function subscribeRoomPresence(
  roomId: string,
  onViewerUids: (uids: string[]) => void
): Unsubscribe {
  return listenWithRetry(
    collection(db, 'liveRooms', roomId, 'rtc'),
    (snap) => {
      const uids = snap.docs
        .map((docSnap) => String(docSnap.data().viewerUid ?? docSnap.id))
        .filter(Boolean);
      onViewerUids(Array.from(new Set(uids)));
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/rtc`)
  );
}

// Live likes: each viewer owns a likes/{uid} counter doc; the UI sums all
// counters in real time. Updates are additive only, capped per write.
export function subscribeRoomLikes(
  roomId: string,
  onTotal: (total: number) => void
): Unsubscribe {
  return listenWithRetry(
    collection(db, 'liveRooms', roomId, 'likes'),
    (snap) => {
      let total = 0;
      snap.forEach((docSnap) => {
        total += Math.max(0, Number(docSnap.data().count ?? 0));
      });
      onTotal(total);
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `liveRooms/${roomId}/likes`)
  );
}

export async function sendRoomLikesDoc(
  roomId: string,
  uid: string,
  delta: number
): Promise<void> {
  if (delta <= 0) return;
  const ref = doc(db, 'liveRooms', roomId, 'likes', uid);
  const path = `liveRooms/${roomId}/likes/${uid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        count: increment(delta),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        count: delta,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Host moderation: deleting a viewer's signaling doc closes their peer
// connection and drops them from the presence list.
export async function removeRoomViewerDoc(
  roomId: string,
  viewerUid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'liveRooms', roomId, 'rtc', viewerUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `liveRooms/${roomId}/rtc/${viewerUid}`);
  }
}

export async function updateSeatStateDoc(
  roomId: string,
  seatNumber: number,
  updates: Partial<{
    status: GuestSeat['status'];
    isMuted: boolean;
    occupantUid: string;
    occupantName: string;
    occupantUsername: string;
    occupantAvatarColor: string;
    occupantFrameId: string;
    isLocked: boolean;
    isSpeaking: boolean;
  }>
): Promise<void> {
  const path = `liveRooms/${roomId}/seats/seat_${seatNumber}`;
  try {
    await updateDoc(doc(db, 'liveRooms', roomId, 'seats', `seat_${seatNumber}`), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWalletBalance(
  uid: string,
  onWallet: (coins: number, diamonds: number, tradingCoins: number) => void
): () => void {
  return listenWithRetry(
    doc(db, 'wallets', uid),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        onWallet(
          Number(d.coinBalance ?? 0),
          Number(d.diamondBalance ?? 0),
          Number(d.tradingCoinBalance ?? 0)
        );
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, `wallets/${uid}`)
  );
}

// Ledger window re-reads on every new transaction, so it is only attached
// while a money view is open and kept small to protect the daily read quota.
export function subscribeWalletTransactions(
  uid: string,
  onTransactions: (txs: WalletTransaction[]) => void
): () => void {
  return listenWithRetry(
    query(collection(db, 'wallets', uid, 'transactions'), orderBy('createdAt', 'desc'), limit(25)),
    (snap) => {
      const list = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const sortMs =
            d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
          return {
            sortMs,
            tx: {
              transactionId: String(d.transactionId),
              uid: d.uid ? String(d.uid) : undefined,
              currency: d.currency,
              direction: d.direction,
              amount: Number(d.amount),
              reason: String(d.reason),
              counterparty: d.counterparty ? String(d.counterparty) : undefined,
              idempotencyKey: String(d.idempotencyKey),
              timestampLabel: formatTimestamp(d.createdAt),
            } as WalletTransaction,
          };
        })
        .sort((a, b) => b.sortMs - a.sortMs)
        .map((x) => x.tx);
      onTransactions(list);
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `wallets/${uid}/transactions`)
  );
}

/**
 * Admin-only platform-wide ledger: newest transactions across every wallet.
 * Uses a collection-group query; security rules allow it for admins.
 */
export function subscribeAllTransactions(
  onTransactions: (txs: WalletTransaction[]) => void,
  max = 200,
  fallbackUid?: string
): () => void {
  return listenWithRetry(
    query(collectionGroup(db, 'transactions'), orderBy('createdAt', 'desc'), limit(max)),
    (snap) => {
      onTransactions(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            transactionId: String(d.transactionId ?? docSnap.id),
            uid: d.uid ? String(d.uid) : undefined,
            currency: d.currency,
            direction: d.direction,
            amount: Number(d.amount),
            reason: String(d.reason),
            counterparty: d.counterparty ? String(d.counterparty) : undefined,
            idempotencyKey: String(d.idempotencyKey),
            timestampLabel: formatTimestamp(d.createdAt),
          } as WalletTransaction;
        })
      );
    },
    (error) => {
      // Missing collection-group index (or similar) must not leave the admin
      // wallet tab silently empty: fall back to the caller's own ledger.
      console.warn('[admin] all-transactions query failed, using own ledger:', error);
      if (fallbackUid) {
        subscribeWalletTransactions(fallbackUid, onTransactions);
      } else {
        onTransactions([]);
      }
    }
  );
}

export interface GiftRecipient {
  uid: string;
  username: string;
  displayName: string;
}

/**
 * Chat announcement for a settled gift. The ROOM path posts this into the
 * room chat; the CONVERSATION (DM) path hands it to the caller, because DM
 * threads live in Supabase and have no Firestore conversation document.
 */
export interface GiftAnnouncement {
  text: string;
  giftId: string;
  giftName: string;
  giftCurrency: CurrencyType;
  giftAmount: number;
  giftRecipientUid: string;
  giftRecipientName: string;
  giftRecipientDiamonds: number;
}

export type GiftContext = {
  type: 'ROOM' | 'CONVERSATION';
  id: string;
};

export async function sendVirtualGiftTransaction(
  context: GiftContext,
  sender: UserProfile,
  recipient: GiftRecipient,
  gift: GiftCatalogItem
): Promise<{ recipientDiamonds: number; announcement: GiftAnnouncement }> {
  return sendGiftTransactionCore(context, sender, recipient, gift);
}

export async function sendLuckyGiftTransaction(
  context: GiftContext,
  sender: UserProfile,
  recipient: GiftRecipient,
  box: LuckyGiftBox,
  roll: LuckyRoll
): Promise<{ recipientDiamonds: number; announcement: GiftAnnouncement }> {
  const gift: GiftCatalogItem = {
    giftId: box.giftId,
    name: `${box.name} ×${roll.multiplier}`,
    currency: 'COIN',
    price: box.price,
    accentHex: box.accentHex,
    imageUrl: box.imageUrl,
    effect: (box.effect ?? 'burst') as import('../types/app').GiftEffectKind,
  };
  return sendGiftTransactionCore(context, sender, recipient, gift, {
    luckyValue: (roll as any).value ?? 0,
    luckyMultiplier: Math.round(roll.multiplier * 10),
  });
}

/**
 * Sends a gift (or a Lucky open) and settles every wallet movement in one
 * Firestore transaction. The gift receipt written here is the security anchor
 * for the wallet credits the rules allow.
 */
type LuckyReceiptExtras = { luckyValue: number; luckyMultiplier: number };

async function sendGiftTransactionCore(
  context: GiftContext,
  sender: UserProfile,
  recipient: GiftRecipient,
  gift: GiftCatalogItem,
  lucky?: LuckyReceiptExtras
): Promise<{ recipientDiamonds: number; announcement: GiftAnnouncement }> {
  if (recipient.uid === sender.uid) {
    throw new Error('You cannot send a gift to yourself.');
  }

  const eventId = `gift_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const senderWalletRef = doc(db, 'wallets', sender.uid);
  const recipientWalletRef = doc(db, 'wallets', recipient.uid);
  const senderTxId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const recipientTxId = `tx_r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const senderTxRef = doc(db, 'wallets', sender.uid, 'transactions', senderTxId);
  const recipientTxRef = doc(db, 'wallets', recipient.uid, 'transactions', recipientTxId);
  const eventRef = doc(db, 'giftEvents', eventId);
  // Only the ROOM chat announcement is written from Firestore. DM threads are
  // owned by Supabase now (conversation ids are Supabase UUIDs), so there is no
  // Firestore `conversations/{id}` document to write into — attempting it made
  // the whole gift transaction fail with PERMISSION_DENIED. The DM caller
  // posts the announcement through the DM API after the wallet settles.
  const msgId = `msg_gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const msgRef =
    context.type === 'ROOM'
      ? doc(db, 'liveRooms', context.id, 'messages', msgId)
      : null;

  // Recipient always receives 2% of the gift price as Diamonds (deterministic).
  // Lucky open: 2% of gift_price. Normal gift: 70% of gift_price (historical).
  const recipientDiamonds = lucky
    ? Math.floor(gift.price * 0.02)
    : Math.floor(gift.price * 0.7);
  const giftMessage = lucky
    ? `Opened ${gift.name} · won ${lucky.luckyValue.toLocaleString()} Coins · @${recipient.username} +${recipientDiamonds.toLocaleString()} Diamonds`
    : `Sent ${gift.name} to @${recipient.username} (+${recipientDiamonds.toLocaleString()} Diamonds)`;

  // Shared fields for the chat / DM announcement of the gift.
  const giftMessageFields = {
    isGiftEvent: true,
    giftId: gift.giftId,
    giftName: gift.name,
    giftCurrency: gift.currency,
    giftAmount: gift.price,
    giftRecipientUid: recipient.uid,
    giftRecipientName: clampStr(recipient.displayName || recipient.username, 64),
    giftRecipientDiamonds: recipientDiamonds,
  };

  // The DM announcement is handed back to the caller: DM threads live in
  // Supabase, so the chat notice is posted through the DM API once the wallet
  // transaction has settled.
  const announcement: GiftAnnouncement = {
    text: giftMessage,
    giftId: gift.giftId,
    giftName: gift.name,
    giftCurrency: gift.currency,
    giftAmount: gift.price,
    giftRecipientUid: recipient.uid,
    giftRecipientName: giftMessageFields.giftRecipientName,
    giftRecipientDiamonds: recipientDiamonds,
  };

  try {
    await runTransaction(db, async (tx) => {
      // All reads must happen before the first write in a Firestore transaction.
      // Only the sender's own wallet and the public recipient profile are
      // read: a plain USER is not allowed to read another user's wallet, and
      // doing so aborted every gift with PERMISSION_DENIED. Credits are applied
      // with increment(); the rules validate the exact delta against the gift
      // receipt written below.
      const [walletSnap, recipientUserSnap] = await Promise.all([
        tx.get(senderWalletRef),
        tx.get(doc(db, 'users', recipient.uid)),
      ]);

      if (!walletSnap.exists()) throw new Error('Wallet not initialized.');

      const w = walletSnap.data();
      const coins = Number(w.coinBalance ?? 0);
      const diamonds = Number(w.diamondBalance ?? 0);

      if (gift.currency === 'COIN' && coins < gift.price) {
        throw new Error(`Insufficient Coins (need ${gift.price}).`);
      }
      if (gift.currency === 'DIAMOND' && diamonds < gift.price) {
        throw new Error(`Insufficient Diamonds (need ${gift.price}).`);
      }

      // Agency commission metadata (resolved before writes).
      let commissionUid: string | undefined;
      let commissionAmount = 0;
      let commissionRate = 0;
      let commissionWalletRef: DocumentReference | null = null;

      if (recipientUserSnap.exists()) {
        const rData = recipientUserSnap.data();
        const agencyUid = rData.superAgentUid || rData.hostAgencyUid;
        if (
          typeof agencyUid === 'string' &&
          agencyUid &&
          agencyUid !== recipient.uid &&
          agencyUid !== sender.uid
        ) {
          // 5% for agents, 10% for hosts.
          const ratePct = rData.accountType === 'AGENT' ? 5 : 10;
          const amount = Math.max(1, Math.floor((gift.price * ratePct) / 100));
          commissionUid = agencyUid;
          commissionAmount = amount;
          commissionRate = ratePct;
          commissionWalletRef = doc(db, 'wallets', agencyUid);
        }
      }

      // 1. Debit the sender. A Lucky open spends the box price and credits
      // the revealed win straight back as Coins, so the wallet nets
      // luckyValue - price.
      const luckyWinCoins = lucky ? lucky.luckyValue : 0;
      const senderCoinBalance =
        gift.currency === 'COIN' ? coins - gift.price + luckyWinCoins : coins;
      tx.update(senderWalletRef, {
        coinBalance: senderCoinBalance,
        diamondBalance: gift.currency === 'DIAMOND' ? diamonds - gift.price : diamonds,
        ...(lucky ? { lastGiftEventId: eventId } : {}),
        updatedAt: serverTimestamp(),
      });

      // Server-backed level counter: cumulative Coins gifted, monotonic.
      tx.update(doc(db, 'users', sender.uid), {
        giftedCoins: increment(gift.price),
        updatedAt: serverTimestamp(),
      });

      tx.set(senderTxRef, {
        transactionId: senderTxId,
        uid: sender.uid,
        currency: gift.currency,
        direction: 'DEBIT',
        amount: gift.price,
        reason: clampStr(`Sent ${gift.name} to @${recipient.username}`, 160),
        counterparty: clampStr(`@${recipient.username}`, 64),
        idempotencyKey: eventId,
        createdAt: serverTimestamp(),
      });

      if (lucky) {
        const winTxId = `tx_w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        tx.set(doc(db, 'wallets', sender.uid, 'transactions', winTxId), {
          transactionId: winTxId,
          uid: sender.uid,
          currency: 'COIN',
          direction: 'CREDIT',
          amount: lucky.luckyValue,
          reason: clampStr(`Lucky win: ${gift.name}`, 160),
          idempotencyKey: eventId,
          createdAt: serverTimestamp(),
        });
      }

      // 2. Credit the recipient with Diamonds (no prior wallet read needed).
      tx.update(recipientWalletRef, {
        diamondBalance: increment(recipientDiamonds),
        lastGiftEventId: eventId,
        updatedAt: serverTimestamp(),
      });
      tx.set(recipientTxRef, {
        transactionId: recipientTxId,
        uid: recipient.uid,
        currency: 'DIAMOND',
        direction: 'CREDIT',
        amount: recipientDiamonds,
        reason: clampStr(`Received ${gift.name} from @${sender.username}`, 160),
        counterparty: clampStr(`@${sender.username}`, 64),
        idempotencyKey: eventId,
        createdAt: serverTimestamp(),
      });

      // 3. Agency commission (optional).
      if (commissionUid && commissionAmount > 0 && commissionWalletRef) {
        const commissionTxId = `tx_c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        tx.update(commissionWalletRef, {
          diamondBalance: increment(commissionAmount),
          lastGiftEventId: eventId,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'wallets', commissionUid, 'transactions', commissionTxId), {
          transactionId: commissionTxId,
          uid: commissionUid,
          currency: 'DIAMOND',
          direction: 'CREDIT',
          amount: commissionAmount,
          reason: clampStr(
            `Agency Commission (${commissionRate}%): @${recipient.username} received ${gift.name}`,
            160
          ),
          counterparty: clampStr(`@${recipient.username}`, 64),
          idempotencyKey: eventId,
          createdAt: serverTimestamp(),
        });

        const storyId = `story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const d = new Date();
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        tx.set(doc(db, 'agencyCommissions', storyId), {
          id: storyId,
          eventId,
          superAgentUid: commissionUid,
          memberUid: recipient.uid,
          memberUsername: clampStr(recipient.username, 32),
          memberDisplayName: clampStr(recipient.displayName || recipient.username, 64),
          memberType: recipientUserSnap.data()?.accountType === 'AGENT' ? 'AGENT' : 'HOST',
          giftName: gift.name,
          giftPrice: gift.price,
          commissionRate: commissionRate / 100,
          commissionAmount,
          dateKey,
          createdAt: serverTimestamp(),
          timestampMillis: Date.now(),
        });
      }

      // 4. Immutable gift event receipt — the security anchor for wallet credits.
      tx.set(eventRef, {
        eventId,
        contextType: context.type,
        contextId: context.id,
        senderUid: sender.uid,
        senderUsername: clampStr(sender.username, 32),
        recipientUid: recipient.uid,
        recipientUsername: clampStr(recipient.username, 32),
        recipientDisplayName: clampStr(recipient.displayName || recipient.username, 64),
        giftId: clampStr(gift.giftId, 48),
        giftName: clampStr(gift.name, 48),
        giftCurrency: gift.currency,
        giftAmount: gift.price,
        recipientDiamonds,
        ...(commissionUid
          ? { commissionUid, commissionAmount, commissionRate }
          : {}),
        ...(lucky
          ? { luckyValue: lucky.luckyValue, luckyMultiplier: lucky.luckyMultiplier }
          : {}),
        createdAt: serverTimestamp(),
      });

      // 5. The direct-message announcement is NOT written from Firestore.
      //    DM threads are owned by Supabase now (their conversation ids are
      //    Supabase UUIDs, not Firestore `conv_*` ids), so there is no parent
      //    `conversations/{id}` document for the rules to check membership
      //    against — the write was denied and rolled back the whole gift.
      //    The DM notice is posted through the DM API after the wallet has
      //    settled (see the returned `announcement`).
    });

    // 6. Best-effort ROOM chat announcement. The chat write has its own
    //    permission rules (the room must still be LIVE and viewable), so it is
    //    deliberately kept OUT of the wallet transaction: a closed room, a
    //    deleted room or a lost view permission must never roll back a gift
    //    that already moved Coins/Diamonds. A failed chat write is logged, it
    //    does not turn a settled gift into a failed one.
    if (context.type === 'ROOM' && msgRef) {
      try {
        await setDoc(msgRef, {
          id: msgId,
          roomId: context.id,
          uid: sender.uid,
          username: clampStr(sender.username, 32),
          displayName: clampStr(sender.displayName, 64),
          accountType: sender.accountType,
          text: clampStr(giftMessage, 400),
          ...giftMessageFields,
          createdAt: serverTimestamp(),
        });
      } catch (messageError) {
        console.warn(
          'Gift settled, but the room chat message could not be posted:',
          messageError
        );
      }
    }

    return { recipientDiamonds, announcement };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('Recipient')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${sender.uid}`);
  }
}

function gameTxDocId(idempotencyKey: string): string {
  return idempotencyKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
}

// Optimistic-concurrency failures ("the stored version does not match the
// required base version") happen when several clients touch the same wallet
// document at once. These are safe to retry: the idempotency doc below makes
// the retry skip the move when the first attempt actually committed.
const GAME_TX_MAX_ATTEMPTS = 6;
const GAME_TX_RETRY_DELAY_MS = 300;

function isOptimisticWriteError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (code === 'aborted' || code === 'failed-precondition') return true;
  return /does not match the required base version|Please try again|concurrent|contention|conflict|stale version|transaction was aborted|aborted/i.test(
    error.message
  );
}


// Exactly-once game wallet ops: the transaction doc id IS the idempotency key,
// so a retry after a network failure sees the existing doc and skips the move.
export async function gameCoinDebit(
  uid: string,
  amount: number,
  reason: string,
  idempotencyKey: string
): Promise<string> {
  const txId = gameTxDocId(idempotencyKey);
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'wallets', uid, 'transactions', txId);
  let lastError: unknown;
  for (let attempt = 1; attempt <= GAME_TX_MAX_ATTEMPTS; attempt += 1) {
    try {
      await runTransaction(db, async (tx) => {
        const [walletSnap, existing] = await Promise.all([tx.get(walletRef), tx.get(txRef)]);
        if (existing.exists()) return;
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
        const coins = Number(walletSnap.data().coinBalance ?? 0);
        if (coins < amount) throw new Error(`Insufficient Coins (need ${amount.toLocaleString('en-US')}).`);
        tx.update(walletRef, { coinBalance: coins - amount, updatedAt: serverTimestamp() });
        tx.set(txRef, {
          transactionId: txId,
          uid,
          currency: 'COIN',
          direction: 'DEBIT',
          amount,
          reason: clampStr(reason, 160),
          idempotencyKey,
          createdAt: serverTimestamp(),
        });
      });
      void bumpRewardProgress(uid, 'gamesPlayed', 1);
      return txId;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
      if (error instanceof Error && error.message.startsWith('Wallet not')) throw error;
      lastError = error;
      if (!isOptimisticWriteError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, GAME_TX_RETRY_DELAY_MS * attempt));
  }
  handleFirestoreError(lastError, OperationType.WRITE, `wallets/${uid}`);
}

/**
 * Debits many stakes in ONE wallet transaction: a burst of taps updates the
 * balance once instead of fighting over the same wallet document N times.
 * Returns the ledger id per idempotency key; keys that do not fit the
 * balance are omitted (the caller treats them as insufficient funds).
 */
export async function gameCoinDebitMany(
  uid: string,
  items: { amount: number; reason: string; idempotencyKey: string }[]
): Promise<Map<string, string>> {
  if (!items.length) return new Map();
  const walletRef = doc(db, 'wallets', uid);
  const entries = items.map((item) => {
    const txId = gameTxDocId(item.idempotencyKey);
    return { item, txId, ref: doc(db, 'wallets', uid, 'transactions', txId) };
  });
  let lastError: unknown;
  for (let attempt = 1; attempt <= GAME_TX_MAX_ATTEMPTS; attempt += 1) {
    const committed = new Map<string, string>();
    let freshCount = 0;
    try {
      await runTransaction(db, async (tx) => {
        committed.clear();
        freshCount = 0;
        const [walletSnap, existing] = await Promise.all([
          tx.get(walletRef),
          Promise.all(entries.map((e) => tx.get(e.ref))),
        ]);
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
        const coins = Number(walletSnap.data().coinBalance ?? 0);
        let remaining = coins;
        const fresh: { txId: string; ref: ReturnType<typeof doc>; item: (typeof entries)[number]['item'] }[] = [];
        entries.forEach((e, idx) => {
          if (existing[idx].exists()) {
            committed.set(e.item.idempotencyKey, e.txId); // already booked
          } else if (e.item.amount <= remaining) {
            remaining -= e.item.amount;
            fresh.push({ txId: e.txId, ref: e.ref, item: e.item });
            committed.set(e.item.idempotencyKey, e.txId);
          }
        });
        const total = coins - remaining;
        if (total > 0) {
          tx.update(walletRef, { coinBalance: coins - total, updatedAt: serverTimestamp() });
        }
        for (const f of fresh) {
          tx.set(f.ref, {
            transactionId: f.txId,
            uid,
            currency: 'COIN',
            direction: 'DEBIT',
            amount: f.item.amount,
            reason: clampStr(f.item.reason, 160),
            idempotencyKey: f.item.idempotencyKey,
            createdAt: serverTimestamp(),
          });
        }
        freshCount = fresh.length;
      });
      if (freshCount > 0) void bumpRewardProgress(uid, 'gamesPlayed', freshCount);
      return committed;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Wallet not')) throw error;
      lastError = error;
      if (!isOptimisticWriteError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, GAME_TX_RETRY_DELAY_MS * attempt));
  }
  handleFirestoreError(lastError, OperationType.WRITE, `wallets/${uid}`);
}

export async function gameCoinCredit(
  uid: string,
  amount: number,
  reason: string,
  idempotencyKey: string
): Promise<string> {
  const txId = gameTxDocId(idempotencyKey);
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'wallets', uid, 'transactions', txId);
  let lastError: unknown;
  for (let attempt = 1; attempt <= GAME_TX_MAX_ATTEMPTS; attempt += 1) {
    try {
      await runTransaction(db, async (tx) => {
        const [walletSnap, existing] = await Promise.all([tx.get(walletRef), tx.get(txRef)]);
        if (existing.exists()) return;
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
        const coins = Number(walletSnap.data().coinBalance ?? 0);
        tx.update(walletRef, {
          coinBalance: coins + amount,
          lastGameTxId: txId,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          transactionId: txId,
          uid,
          currency: 'COIN',
          direction: 'CREDIT',
          amount,
          reason: clampStr(reason, 160),
          idempotencyKey,
          createdAt: serverTimestamp(),
        });
      });
      return txId;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Wallet not')) throw error;
      lastError = error;
      if (!isOptimisticWriteError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, GAME_TX_RETRY_DELAY_MS * attempt));
  }
  handleFirestoreError(lastError, OperationType.WRITE, `wallets/${uid}`);
}

export async function transferCoins(
  sender: UserProfile,
  recipient: UserProfile,
  amount: number,
  options?: { isAdmin?: boolean }
): Promise<void> {
  const value = Math.floor(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Enter a valid coin amount.');
  }
  if (sender.uid === recipient.uid) {
    throw new Error('Cannot transfer to yourself.');
  }

  const senderRole = resolveCoinTransferRole(sender, options?.isAdmin);
  if (senderRole === 'USER') {
    throw new Error('Only Admin, BD Agent or Agent can transfer coins.');
  }
  if (!canTransferCoinsTo(senderRole, recipient)) {
    throw new Error(
      senderRole === 'AGENT'
        ? 'Agents can only transfer coins to Users.'
        : senderRole === 'SP'
        ? 'SPs can only transfer coins to Agents or Users.'
        : senderRole === 'BD_AGENT'
        ? 'The main BD Agent can only transfer coins to SPs or Agents.'
        : 'This recipient is not allowed for your role.'
    );
  }

  // Agency roles spend from their Coins Trading Balance; Admin spends from Main Balance.
  const debitFromMain = senderRole === 'ADMIN';
  // BD Agent -> SP lands in the SP's Coins Trading Balance. SP -> Agent / User
  // and Agent -> User land in the recipient's Main Balance.
  const recipientGetsTrading = transferDestination(senderRole, recipient) === 'TRADING';

  const senderRef = doc(db, 'wallets', sender.uid);
  const recipientRef = doc(db, 'wallets', recipient.uid);
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 6);
  const debitId = `tx_${stamp}_${rand}`;
  const creditId = `tx_${stamp}_${rand}c`;
  const idempotencyKey = `transfer_${sender.uid}_${recipient.uid}_${stamp.toString(36)}`;
  const debitField = debitFromMain ? 'coinBalance' : 'tradingCoinBalance';
  const creditField = recipientGetsTrading ? 'tradingCoinBalance' : 'coinBalance';
  const destination = recipientGetsTrading ? 'Coins Trading Balance' : 'Main Balance';
  const source = debitFromMain ? 'Main Balance' : 'Coins Trading Balance';
  const debitLedger = {
    transactionId: debitId,
    uid: sender.uid,
    currency: 'COIN',
    direction: 'DEBIT',
    amount: value,
    reason: clampStr(`Transfer to @${recipient.username} (${source})`, 160),
    counterparty: clampStr(`@${recipient.username}`, 64),
    idempotencyKey,
    createdAt: serverTimestamp(),
  };
  const creditLedger = {
    transactionId: creditId,
    uid: recipient.uid,
    currency: 'COIN',
    direction: 'CREDIT',
    amount: value,
    reason: clampStr(`Transfer from @${sender.username} (${destination})`, 160),
    counterparty: clampStr(`@${sender.username}`, 64),
    idempotencyKey,
    createdAt: serverTimestamp(),
  };

  // Quota pauses block runTransaction but plain writes still commit. Admin-only
  // fallback: sequential debit -> credit -> ledgers (rules reject a debit that
  // would go negative). Not atomic, so every completed step is rolled back in
  // REVERSE order on failure - including the recipient credit and any ledger
  // already written - so no partial transfer or minted Coins can remain.
  const adminDirectTransfer = async () => {
    const step = async (label: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        throw new Error(`Transfer failed at ${label}: ${msg}`);
      }
    };
    let debited = false;
    let credited = false;
    let senderLedgerWritten = false;
    let recipientLedgerWritten = false;
    try {
      await step('sender debit', () =>
        updateDoc(senderRef, {
          [debitField]: increment(-value),
          updatedAt: serverTimestamp(),
        })
      );
      debited = true;
      await step('recipient credit', () =>
        updateDoc(recipientRef, {
          [creditField]: increment(value),
          updatedAt: serverTimestamp(),
        })
      );
      credited = true;
      await step('sender ledger', () =>
        setDoc(doc(db, 'wallets', sender.uid, 'transactions', debitId), debitLedger)
      );
      senderLedgerWritten = true;
      await step('recipient ledger', () =>
        setDoc(doc(db, 'wallets', recipient.uid, 'transactions', creditId), creditLedger)
      );
      recipientLedgerWritten = true;
    } catch (error) {
      const rollbackErrors: string[] = [];
      if (recipientLedgerWritten) {
        try {
          await deleteDoc(doc(db, 'wallets', recipient.uid, 'transactions', creditId));
        } catch (e) {
          rollbackErrors.push(`recipient ledger (${e instanceof Error ? e.message : e})`);
        }
      }
      if (senderLedgerWritten) {
        try {
          await deleteDoc(doc(db, 'wallets', sender.uid, 'transactions', debitId));
        } catch (e) {
          rollbackErrors.push(`sender ledger (${e instanceof Error ? e.message : e})`);
        }
      }
      if (credited) {
        try {
          await updateDoc(recipientRef, {
            [creditField]: increment(-value),
            updatedAt: serverTimestamp(),
          });
        } catch (e) {
          rollbackErrors.push(`recipient credit (${e instanceof Error ? e.message : e})`);
        }
      }
      if (debited) {
        try {
          await updateDoc(senderRef, {
            [debitField]: increment(value),
            updatedAt: serverTimestamp(),
          });
        } catch (e) {
          rollbackErrors.push(`sender debit (${e instanceof Error ? e.message : e})`);
        }
      }
      if (rollbackErrors.length > 0) {
        throw new Error(
          `${error instanceof Error ? error.message : String(error)} ` +
            `— rollback failed for ${rollbackErrors.join(', ')}. Please contact support.`
        );
      }
      throw error;
    }
  };

  try {
    await runTransaction(db, async (tx) => {
      // Only the sender's own wallet needs a client-side read. Reading the
      // recipient wallet is denied for a BD Agent (wallet get is limited to
      // owner/admin/SP/agent), which aborted the whole transfer. The
      // recipient is credited with a server-side increment instead; the rules
      // still validate the exact delta using existing()/getAfter().
      const senderSnap = await tx.get(senderRef);
      if (!senderSnap.exists()) {
        throw new Error('Wallet not initialized.');
      }

      const senderMainCoins = Number(senderSnap.data().coinBalance ?? 0);
      const senderTradingCoins = Number(senderSnap.data().tradingCoinBalance ?? 0);

      if (debitFromMain) {
        if (senderMainCoins < value) {
          throw new Error(`Insufficient Main Balance (need ${value.toLocaleString()}).`);
        }
        tx.update(senderRef, {
          coinBalance: senderMainCoins - value,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (senderTradingCoins < value) {
          throw new Error(
            `Insufficient Coins Trading Balance (need ${value.toLocaleString()}).`
          );
        }
        tx.update(senderRef, {
          tradingCoinBalance: senderTradingCoins - value,
          updatedAt: serverTimestamp(),
        });
      }

      if (recipientGetsTrading) {
        tx.update(recipientRef, {
          tradingCoinBalance: increment(value),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(recipientRef, {
          coinBalance: increment(value),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'wallets', sender.uid, 'transactions', debitId), debitLedger);
      tx.set(doc(db, 'wallets', recipient.uid, 'transactions', creditId), creditLedger);
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('Cannot transfer')) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('Enter a valid')) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('Wallet not')) {
      throw error;
    }
    if (senderRole === 'ADMIN' && classifySyncError(error) !== 'fatal') {
      await adminDirectTransfer();
      return;
    }
    if (classifySyncError(error) === 'quota') {
      // The atomic transaction did not commit: nothing moved.
      throw new Error(
        'The server is busy right now - nothing was transferred. Please try again in a moment.'
      );
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${sender.uid}`);
  }
}

/**
 * Convert Main Coins to Diamonds
 * (30% less silently applied under the hood)
 */
export async function convertCoinsToDiamonds(
  uid: string,
  coinAmount: number
): Promise<{ convertedCoins: number; diamondsReceived: number }> {
  const coins = Math.floor(coinAmount);
  if (coins <= 0) throw new Error('Enter a valid coin amount.');

  // 30% reduction applied silently
  const diamondsReceived = Math.floor(coins * 0.70);
  if (diamondsReceived <= 0) throw new Error('Amount too small to convert.');

  const walletRef = doc(db, 'wallets', uid);
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 6);
  const txDebitId = `tx_conv_d_${stamp}_${rand}`;
  const txCreditId = `tx_conv_c_${stamp}_${rand}`;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      if (!snap.exists()) throw new Error('Wallet not initialized.');

      const curCoins = Number(snap.data().coinBalance ?? 0);
      const curDiamonds = Number(snap.data().diamondBalance ?? 0);
      if (curCoins < coins) throw new Error(`Insufficient coins (need ${coins.toLocaleString()}).`);

      tx.update(walletRef, {
        coinBalance: curCoins - coins,
        diamondBalance: curDiamonds + diamondsReceived,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', uid, 'transactions', txDebitId), {
        transactionId: txDebitId,
        uid,
        currency: 'COIN',
        direction: 'DEBIT',
        amount: coins,
        reason: 'Converted to Diamonds',
        idempotencyKey: txDebitId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', uid, 'transactions', txCreditId), {
        transactionId: txCreditId,
        uid,
        currency: 'DIAMOND',
        direction: 'CREDIT',
        amount: diamondsReceived,
        reason: 'Converted from Coins',
        idempotencyKey: txCreditId,
        createdAt: serverTimestamp(),
      });
    });

    return { convertedCoins: coins, diamondsReceived };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
    if (error instanceof Error && error.message.startsWith('Amount too small')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
  }
}

/**
 * Diamonds Withdraw to the next level of the agency ladder.
 * The target receives at most 97% of the withdrawn diamonds in its Coins
 * Trading Balance:
 *   User -> Agent, Agent -> SP, SP -> BD Agent
 */
export async function withdrawDiamondsToAgency(
  sender: UserProfile,
  targetAgency: UserProfile,
  diamondAmount: number
): Promise<{ diamondsDebited: number; recipientTradingCoins: number }> {
  const diamonds = Math.floor(diamondAmount);
  if (diamonds <= 0) throw new Error('Enter a valid diamonds amount.');
  if (diamonds < 100000) throw new Error('Minimum withdrawal is 100,000 Diamonds.');
  if (sender.uid === targetAgency.uid) throw new Error('Cannot withdraw diamonds to yourself.');

  if (!canWithdrawDiamondsTo(sender, targetAgency)) {
    throw new Error(withdrawTargetErrorMessage(sender));
  }

  // 3% reduction applied silently to recipient's trading coins
  const recipientTradingCoins = Math.floor(diamonds * 0.97);
  if (recipientTradingCoins <= 0) throw new Error('Amount too small to withdraw.');

  const senderRef = doc(db, 'wallets', sender.uid);
  const agentRef = doc(db, 'wallets', targetAgency.uid);
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 6);
  const txDebitId = `tx_w_d_${stamp}_${rand}`;
  const txCreditId = `tx_w_c_${stamp}_${rand}`;

  try {
    await runTransaction(db, async (tx) => {
      // Only the caller's own wallet needs a client-side read. Reading the
      // target wallet is denied for USER accounts (wallet get is limited to
      // owner/admin/SP/agent), which aborted the whole withdraw with
      // "Missing or insufficient permissions". Credit with a server-side
      // increment instead; the rules still validate the exact delta using
      // existing()/getAfter() on that document.
      const senderSnap = await tx.get(senderRef);
      if (!senderSnap.exists()) throw new Error('Wallet not initialized.');

      const curDiamonds = Number(senderSnap.data().diamondBalance ?? 0);
      if (curDiamonds < diamonds) {
        throw new Error(`Insufficient diamonds (need ${diamonds.toLocaleString()}).`);
      }

      tx.update(senderRef, {
        diamondBalance: curDiamonds - diamonds,
        updatedAt: serverTimestamp(),
      });

      tx.update(agentRef, {
        tradingCoinBalance: increment(recipientTradingCoins),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', sender.uid, 'transactions', txDebitId), {
        transactionId: txDebitId,
        uid: sender.uid,
        currency: 'DIAMOND',
        direction: 'DEBIT',
        amount: diamonds,
        reason: clampStr(`Diamonds Withdraw to @${targetAgency.username}`, 160),
        counterparty: clampStr(`@${targetAgency.username}`, 64),
        idempotencyKey: txDebitId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', targetAgency.uid, 'transactions', txCreditId), {
        transactionId: txCreditId,
        uid: targetAgency.uid,
        currency: 'COIN',
        direction: 'CREDIT',
        amount: recipientTradingCoins,
        reason: clampStr(`Diamonds Withdraw from @${sender.username} (Trading Balance)`, 160),
        counterparty: clampStr(`@${sender.username}`, 64),
        idempotencyKey: txCreditId,
        createdAt: serverTimestamp(),
      });
    });

    return { diamondsDebited: diamonds, recipientTradingCoins };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
    if (error instanceof Error && error.message.startsWith('Users can only')) throw error;
    if (error instanceof Error && error.message.startsWith('Agents can only')) throw error;
    if (error instanceof Error && error.message.startsWith('SP can only')) throw error;
    if (error instanceof Error && error.message.startsWith('You cannot withdraw')) throw error;
    if (error instanceof Error && error.message.startsWith('Minimum withdrawal')) throw error;
    if (error instanceof Error && error.message.startsWith('Amount too small')) throw error;
    if (error instanceof Error && error.message.startsWith('Wallet not initialized')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `wallets/${sender.uid}`);
  }
}

/**
 * Self Diamonds Withdraw for Super Agents / Agents:
 * own Diamonds -> own Coins Trading Balance (10% fee).
 */
export async function withdrawDiamondsToSelf(
  sender: UserProfile,
  diamondAmount: number
): Promise<{ diamondsDebited: number; tradingCoinsCredited: number }> {
  const diamonds = Math.floor(diamondAmount);
  if (diamonds <= 0) throw new Error('Enter a valid diamonds amount.');
  if (diamonds < 100000) throw new Error('Minimum withdrawal is 100,000 Diamonds.');

  const isAgency =
    sender.accountType === 'AGENT' ||
    sender.accountType === 'SP' ||
    isBdAgentProfile(sender);
  if (!isAgency) {
    throw new Error('Only the BD Agent, SPs and Agents can withdraw diamonds to their own ID.');
  }

  const tradingCoinsCredited = Math.floor(diamonds * 0.9);
  if (tradingCoinsCredited <= 0) throw new Error('Amount too small to withdraw.');

  const walletRef = doc(db, 'wallets', sender.uid);
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 6);
  const txDebitId = `tx_wself_d_${stamp}_${rand}`;
  const txCreditId = `tx_wself_c_${stamp}_${rand}`;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      if (!snap.exists()) throw new Error('Wallet not initialized.');

      const curDiamonds = Number(snap.data().diamondBalance ?? 0);
      if (curDiamonds < diamonds) {
        throw new Error(`Insufficient diamonds (need ${diamonds.toLocaleString()}).`);
      }
      const curTrading = Number(snap.data().tradingCoinBalance ?? 0);

      tx.update(walletRef, {
        diamondBalance: curDiamonds - diamonds,
        tradingCoinBalance: curTrading + tradingCoinsCredited,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', sender.uid, 'transactions', txDebitId), {
        transactionId: txDebitId,
        uid: sender.uid,
        currency: 'DIAMOND',
        direction: 'DEBIT',
        amount: diamonds,
        reason: 'Diamonds Withdraw to own Trading Balance',
        idempotencyKey: txDebitId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', sender.uid, 'transactions', txCreditId), {
        transactionId: txCreditId,
        uid: sender.uid,
        currency: 'COIN',
        direction: 'CREDIT',
        amount: tradingCoinsCredited,
        reason: 'Diamonds Withdraw: Trading Balance credit (10% fee)',
        idempotencyKey: txCreditId,
        createdAt: serverTimestamp(),
      });
    });

    return { diamondsDebited: diamonds, tradingCoinsCredited };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
    if (error instanceof Error && error.message.startsWith('Only the BD Agent')) throw error;
    if (error instanceof Error && error.message.startsWith('Amount too small')) throw error;
    if (error instanceof Error && error.message.startsWith('Minimum withdrawal')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `wallets/${sender.uid}`);
  }
}

/**
 * Coins Exchange: Convert Coins Trading Balance into Main Balance
 * (1:1 exchange, no fee)
 */
export async function exchangeTradingCoinsToMainBalance(
  sender: UserProfile,
  tradingAmount: number
): Promise<{ debitedTrading: number; creditedMain: number }> {
  const uid = sender.uid;
  // The rules only allow this exchange for agency roles. Check it here too so
  // a plain USER gets a clear message instead of a permission error.
  const isAgency =
    sender.accountType === 'AGENT' ||
    sender.accountType === 'SP' ||
    isBdAgentProfile(sender);
  if (!isAgency) {
    throw new Error(
      'Only the BD Agent, SPs and Agents can exchange Trading Coins into their Main Balance.'
    );
  }

  const value = Math.floor(tradingAmount);
  if (value <= 0) throw new Error('Enter a valid coin amount.');

  const creditedMain = value;
  if (creditedMain <= 0) throw new Error('Amount too small to exchange.');

  const walletRef = doc(db, 'wallets', uid);
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 6);
  const txDebitId = `tx_ex_d_${stamp}_${rand}`;
  const txCreditId = `tx_ex_c_${stamp}_${rand}`;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      if (!snap.exists()) throw new Error('Wallet not initialized.');

      const curTrading = Number(snap.data().tradingCoinBalance ?? 0);
      const curMain = Number(snap.data().coinBalance ?? 0);

      if (curTrading < value) {
        throw new Error(`Insufficient trading balance (need ${value.toLocaleString()}).`);
      }

      tx.update(walletRef, {
        tradingCoinBalance: curTrading - value,
        coinBalance: curMain + creditedMain,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', uid, 'transactions', txDebitId), {
        transactionId: txDebitId,
        uid,
        currency: 'COIN',
        direction: 'DEBIT',
        amount: value,
        reason: 'Coins Exchange: Debited Trading Balance',
        idempotencyKey: txDebitId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallets', uid, 'transactions', txCreditId), {
        transactionId: txCreditId,
        uid,
        currency: 'COIN',
        direction: 'CREDIT',
        amount: creditedMain,
        reason: 'Coins Exchange: Credited to Main Balance',
        idempotencyKey: txCreditId,
        createdAt: serverTimestamp(),
      });
    });

    return { debitedTrading: value, creditedMain };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
  }
}

export function subscribeFollowsAndBlocks(
  uid: string,
  onFollows: (uids: string[]) => void,
  onBlocks: (uids: string[]) => void
): () => void {
  const unsubFollows = listenWithRetry(
    query(collection(db, 'follows'), where('followerUid', '==', uid), limit(100)),
    (snap) => {
      onFollows(snap.docs.map((d) => String(d.data().targetUid)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'follows')
  );

  const unsubBlocks = listenWithRetry(
    query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(100)),
    (snap) => {
      onBlocks(snap.docs.map((d) => String(d.data().blockedUid)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'blocks')
  );

  return () => {
    unsubFollows();
    unsubBlocks();
  };
}

export async function toggleFollowDoc(
  followerUid: string,
  targetUid: string,
  currentlyFollowing: boolean
): Promise<void> {
  const followId = `${followerUid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const targetUserRef = doc(db, 'users', targetUid);

  const batch = writeBatch(db);
  if (currentlyFollowing) {
    batch.delete(followRef);
    batch.update(targetUserRef, {
      followersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(followRef, {
      followerUid,
      targetUid,
      createdAt: serverTimestamp(),
    });
    batch.update(targetUserRef, {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }

  if (!currentlyFollowing) {
    // Best-effort follower notification; a missing notification collection
    // must never make the follow itself fail.
    void getDoc(doc(db, 'users', followerUid))
      .then((snapshot) => {
        if (!snapshot.exists()) return;
        const d = snapshot.data();
        return sendNotificationDoc({
          toUid: targetUid,
          actor: {
            uid: followerUid,
            username: String(d.username ?? ''),
            displayName: String(d.displayName ?? 'Creator'),
          },
          type: 'NEW_FOLLOWER',
          title: 'New follower',
          body: `${String(d.displayName ?? 'Someone')} started following you.`,
          notificationId: `follow_${followerUid}_${targetUid}`,
        });
      })
      .catch(() => undefined);
  }
}

export async function toggleBlockDoc(
  blockerUid: string,
  blockedUid: string,
  currentlyBlocked: boolean
): Promise<void> {
  const blockId = `${blockerUid}_${blockedUid}`;
  const blockRef = doc(db, 'blocks', blockId);
  try {
    if (currentlyBlocked) {
      await deleteDoc(blockRef);
    } else {
      await setDoc(blockRef, {
        blockerUid,
        blockedUid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blocks/${blockId}`);
  }
}

export function subscribeConversationsList(
  uid: string,
  onData: (convs: Conversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('memberUids', 'array-contains', uid),
    limit(40)
  );
  return listenWithRetry(
    q,
    (snap) => {
      const list: Conversation[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const members = Array.isArray(d.memberUids)
          ? (d.memberUids as string[])
          : [];
        const partner = members.find((m) => m !== uid) ?? uid;
        const lastSenderUid = d.lastSenderUid ? String(d.lastSenderUid) : partner;
        const unreadCounts =
          d.unreadCounts && typeof d.unreadCounts === 'object'
            ? (d.unreadCounts as Record<string, unknown>)
            : {};
        const readAt =
          d.readAt && typeof d.readAt === 'object'
            ? (d.readAt as Record<string, unknown>)
            : {};
        return {
          conversationId: String(d.conversationId),
          participantUid: partner,
          unreadCount: Math.max(0, Number(unreadCounts[uid] ?? 0)),
          lastSenderUid,
          lastMessageAtMs: d.lastMessageAtMs
            ? Number(d.lastMessageAtMs)
            : d.updatedAt instanceof Timestamp
              ? d.updatedAt.toMillis()
              : undefined,
          readAt: Object.fromEntries(
            Object.entries(readAt).map(([k, v]) => [k, Number(v ?? 0)])
          ),
          messages: d.lastMessageText
            ? [
                {
                  id: 'preview',
                  senderUid: lastSenderUid,
                  text: String(d.lastMessageText),
                  timestampLabel: formatTimestamp(d.updatedAt),
                },
              ]
            : [],
        };
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'conversations')
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  uid: string,
  onData: (messages: DirectMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    where('memberUids', 'array-contains', uid),
    limit(50)
  );
  return listenWithRetry(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const sortMs =
            d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
          return {
            sortMs,
            msg: {
              id: String(d.id),
              senderUid: String(d.senderUid),
              text: String(d.text),
              timestampLabel: formatTimestamp(d.createdAt),
              createdAtMs:
                typeof d.createdAtMs === 'number'
                  ? Number(d.createdAtMs)
                  : sortMs,
              kind: d.kind,
              mediaUrl: d.mediaUrl ? String(d.mediaUrl) : undefined,
              mediaName: d.mediaName ? String(d.mediaName) : undefined,
              durationMs:
                typeof d.durationMs === 'number' ? Number(d.durationMs) : undefined,
              replyTo: d.replyToId
                ? {
                    id: String(d.replyToId),
                    senderName: String(d.replySenderName ?? ''),
                    text: String(d.replyText ?? ''),
                  }
                : undefined,
              isGiftEvent: Boolean(d.isGiftEvent ?? false),
              giftId: d.giftId ? String(d.giftId) : undefined,
              giftName: d.giftName ? String(d.giftName) : undefined,
              giftCurrency: d.giftCurrency,
              giftAmount:
                typeof d.giftAmount === 'number' ? Number(d.giftAmount) : undefined,
              giftRecipientUid: d.giftRecipientUid
                ? String(d.giftRecipientUid)
                : undefined,
              giftRecipientName: d.giftRecipientName
                ? String(d.giftRecipientName)
                : undefined,
              giftRecipientDiamonds:
                typeof d.giftRecipientDiamonds === 'number'
                  ? Number(d.giftRecipientDiamonds)
                  : undefined,
            } as DirectMessage,
          };
        })
        .sort((a, b) => a.sortMs - b.sortMs)
        .map((x) => x.msg);
      onData(msgs);
    },
    (error) =>
      handleFirestoreError(
        error,
        OperationType.LIST,
        `conversations/${conversationId}/messages`
      )
  );
}

export async function ensureConversationDoc(
  myUid: string,
  partnerUid: string
): Promise<string> {
  const sorted = [myUid, partnerUid].sort();
  const convId = `conv_${sorted[0].slice(0, 14)}_${sorted[1].slice(0, 14)}`;
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        conversationId: convId,
        memberUids: sorted,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export function subscribePromotions(
  onData: (records: AccountPromotionRecord[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'accountPromotions'), limit(40)),
    (snap) => {
      const list = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          promotionId: String(d.promotionId),
          actorUid: String(d.actorUid),
          actorUsername: String(d.actorUsername),
          targetUid: String(d.targetUid),
          targetUsername: String(d.targetUsername),
          beforeType: d.beforeType,
          afterType: d.afterType,
          timestampLabel: formatTimestamp(d.createdAt),
        } as AccountPromotionRecord;
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'accountPromotions')
  );
}

export async function promoteUserDoc(
  actor: UserProfile,
  target: UserProfile,
  afterType: 'USER' | 'AGENT' | 'SP'
): Promise<{ agentId?: string }> {
  const check = canActorTransitionRole({
    isBdAgent: isBdAgentProfile(actor),
    actorAccountType: actor.accountType,
    actorUid: actor.uid,
    targetUid: target.uid,
    targetAccountType: target.accountType,
    afterType,
  });
  if (!check.ok) {
    throw new Error('reason' in check ? check.reason : 'Authorization failed.');
  }

  const action = check.action;
  const promoId = `promo_${Date.now()}_${target.uid.slice(0, 8)}`;
  const auditRef = doc(db, 'accountPromotions', promoId);
  const auditPayload = {
    promotionId: promoId,
    actorUid: actor.uid,
    actorUsername: clampStr(actor.username, 32),
    targetUid: target.uid,
    targetUsername: clampStr(target.username, 32),
    beforeType: target.accountType,
    afterType,
    createdAt: serverTimestamp(),
  };

  // SP <-> USER transitions (BD Agent only) keep the original lightweight flow.
  if (afterType === 'SP' || (action === 'DEMOTE' && target.accountType === 'SP')) {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', target.uid), {
      accountType: afterType,
      updatedAt: serverTimestamp(),
    });
    batch.set(auditRef, auditPayload);
    try {
      await batch.commit();
      mirrorUserToDirectory(target.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `accountPromotions/${promoId}`);
    }
    return {};
  }

  // USER <-> AGENT transitions: a real Promote/Demote with an Agent ID.
  const userRef = doc(db, 'users', target.uid);
  const lockRef = doc(db, 'hostAssignments', target.uid);
  const memberRef = doc(db, 'agencyMembers', `${actor.uid}_${target.uid}`);

  // Allocate the Agent ID from the same atomic counter used for platform IDs,
  // so it can never duplicate an existing ID.
  let agentId: string | undefined;
  if (action === 'PROMOTE') {
    agentId = await nextUserPlatformId();
  }

  try {
    await runTransaction(db, async (tx) => {
      // IMPORTANT: Firestore requires every read before any write. Read both
      // documents first, then perform all updates/sets/deletes below.
      const [userSnap, lockSnap] = await Promise.all([tx.get(userRef), tx.get(lockRef)]);
      if (!userSnap.exists()) throw new Error('This user no longer exists.');
      const data = userSnap.data();
      const currentType = String(data.accountType ?? '');

      if (action === 'PROMOTE') {
        if (currentType !== 'USER') {
          throw new Error('This account is no longer a User and cannot be promoted.');
        }
        if (String(data.agentId ?? '')) {
          throw new Error('This account already has an Agent ID.');
        }
        if (!agentId) throw new Error('Agent ID could not be allocated.');

        // Save the original identity first so Demote can restore it exactly.
        tx.update(userRef, {
          accountType: 'AGENT',
          previousAccountType: currentType,
          userPlatformId: String(data.platformId ?? ''),
          agentId,
          superAgentUid: actor.uid,
          promotedBy: actor.uid,
          promotedAtMillis: Date.now(),
          updatedAt: serverTimestamp(),
        });

        if (lockSnap.exists()) {
          const lockAgency = String(lockSnap.data().agencyUid ?? '');
          if (lockAgency && lockAgency !== actor.uid) {
            throw new Error('This user is already assigned to another agency.');
          }
          tx.update(lockRef, { memberType: 'AGENT', updatedAt: serverTimestamp() });
        } else {
          tx.set(lockRef, {
            hostUid: target.uid,
            agencyUid: actor.uid,
            memberType: 'AGENT',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(
          memberRef,
          {
            id: memberRef.id,
            superAgentUid: actor.uid,
            memberUid: target.uid,
            memberPlatformId: String(data.platformId ?? target.platformId),
            memberUsername: clampStr(String(data.username ?? target.username), 32),
            memberDisplayName: clampStr(String(data.displayName ?? target.displayName), 64),
            memberType: 'AGENT',
            commissionRate: 0.05,
            createdAt: serverTimestamp(),
            createdAtMillis: Date.now(),
          },
          { merge: true }
        );
      } else {
        if (currentType !== 'AGENT') {
          throw new Error('This account is no longer an Agent and cannot be demoted.');
        }
        if (String(data.superAgentUid ?? '') && data.superAgentUid !== actor.uid) {
          throw new Error('This Agent belongs to another agency.');
        }

        if (lockSnap.exists() && String(lockSnap.data().agencyUid ?? '') === actor.uid) {
          tx.delete(lockRef);
        }

        // Restore the User identity saved at promotion. platformId itself was
        // never changed, so DMs, presence and history stay intact.
        tx.update(userRef, {
          accountType: 'USER',
          agentId: '',
          previousAccountType: '',
          userPlatformId: '',
          superAgentUid: '',
          hostAgencyUid: '',
          isHost: false,
          promotedBy: '',
          promotedAtMillis: 0,
          updatedAt: serverTimestamp(),
        });

        tx.delete(memberRef);
      }

      // Use the fresh account type for the audit record so rules can verify it.
      tx.set(auditRef, { ...auditPayload, beforeType: currentType });
    });
    mirrorUserToDirectory(target.uid);
    if (action === 'PROMOTE') mirrorUserToDirectory(actor.uid);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('This user') ||
        error.message.startsWith('This account') ||
        error.message.startsWith('This Agent') ||
        error.message.startsWith('Agent ID'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${target.uid}`);
  }

  return { agentId };
}

export function subscribeReports(
  uid: string,
  canModerate: boolean,
  onData: (reports: ReportRecord[]) => void
): Unsubscribe {
  const q = canModerate
    ? query(collection(db, 'reports'), limit(50))
    : query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(30));
  return listenWithRetry(
    q,
    (snap) => {
      const list: ReportRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          reportId: String(d.reportId),
          targetType: d.targetType,
          targetId: String(d.targetId),
          targetLabel: String(d.targetLabel),
          reason: String(d.reason),
          reporterUsername: String(d.reporterUsername),
          status: d.status,
          timestampLabel: formatTimestamp(d.createdAt),
        };
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
  );
}

export async function submitReportDoc(payload: {
  targetType: 'ROOM' | 'USER';
  targetId: string;
  targetLabel: string;
  reason: string;
  reporter: UserProfile;
}): Promise<void> {
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetLabel: clampStr(payload.targetLabel, 140),
      reason: clampStr(payload.reason, 240),
      reporterUid: payload.reporter.uid,
      reporterUsername: clampStr(payload.reporter.username, 32),
      status: 'OPEN',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function resolveReportDoc(reportId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'RESOLVED',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

// ==========================================
// SUPER AGENT: MY AGENT & MY HOST
// ==========================================

export async function addAgencyMemberDoc(
  superAgent: UserProfile,
  targetUser: UserProfile,
  memberType: 'AGENT' | 'HOST'
): Promise<void> {
  // A Host can only be created by the user themselves: they must enter the
  // SP/Agent ID in "My Agent" so the assignment is a real opt-in. An SP/Agent
  // can never turn someone into their Host.
  if (memberType === 'HOST') {
    throw new Error(
      'To add a Host, the User must enter your ID in "My Agency". ' +
        'An SP/Agent cannot make a User a Host directly.'
    );
  }

  // Adding an Agent now goes through the Promote flow: an Agent ID is
  // assigned and the original identity is saved for Demote.
  await promoteUserDoc(superAgent, targetUser, 'AGENT');
}

/**
 * Removes a Host or Agent from this agency and releases the exclusive lock, so
 * the member can join a different SP/Agent afterwards.
 * Only the owning SP/Agent (or an admin) may do this.
 */
export async function removeAgencyMemberDoc(
  superAgent: UserProfile,
  member: AgencyMemberRecord
): Promise<void> {
  if (member.superAgentUid !== superAgent.uid) {
    throw new Error('You can only remove members of your own agency.');
  }
  const memberId = `${superAgent.uid}_${member.memberUid}`;
  const userRef = doc(db, 'users', member.memberUid);
  const lockRef = doc(db, 'hostAssignments', member.memberUid);
  const memberRef = doc(db, 'agencyMembers', memberId);

  // Capture target uid before the transaction scope ends —
  // mirrorUserToDirectory is fire-and-forget and must not cause the transaction to fail.
  let targetUserUid: string | undefined;
  try {
    await runTransaction(db, async (tx) => {
      const [userSnap, lockSnap] = await Promise.all([tx.get(userRef), tx.get(lockRef)]);
      if (!userSnap.exists()) throw new Error('This user no longer exists.');
      const target = userSnap.data();
      const owned =
        target.superAgentUid === superAgent.uid || target.hostAgencyUid === superAgent.uid;
      if (!owned && !target.isHost) throw new Error('This member is not in your agency.');

      const patch: DocumentData = {
        superAgentUid: '',
        hostAgencyUid: '',
        updatedAt: serverTimestamp(),
      };
      if (target.isHost === true) patch.isHost = false;
      tx.update(userRef, patch);
      // Release the lock only when it points at this agency.
      if (lockSnap.exists() && String(lockSnap.data().agencyUid ?? '') === superAgent.uid) {
        tx.delete(lockRef);
      }
      tx.delete(memberRef);
      targetUserUid = target.uid;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('This user no longer') ||
        error.message.startsWith('This member is not') ||
        error.message.startsWith('You can only remove'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `agencyMembers/${memberId}`);
  }
  // Mirror updated profiles to the Supabase read model (fire-and-forget).
  mirrorUserToDirectory(targetUserUid);
  mirrorUserToDirectory(superAgent.uid);
}

export function subscribeAgencyMembers(
  superAgentUid: string,
  memberType: 'AGENT' | 'HOST',
  onData: (members: AgencyMemberRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'agencyMembers'),
    where('superAgentUid', '==', superAgentUid),
    where('memberType', '==', memberType),
    limit(100)
  );

  return listenWithRetry(
    q,
    (snap) => {
      const list: AgencyMemberRecord[] = snap.docs.map((dSnap) => {
        const d = dSnap.data();
        return {
          id: dSnap.id,
          superAgentUid: String(d.superAgentUid),
          memberUid: String(d.memberUid),
          memberPlatformId: String(d.memberPlatformId ?? ''),
          memberUsername: String(d.memberUsername ?? ''),
          memberDisplayName: String(d.memberDisplayName ?? ''),
          memberType: d.memberType ?? memberType,
          commissionRate: Number(d.commissionRate ?? (memberType === 'AGENT' ? 0.05 : 0.10)),
          totalGiftsReceived: Number(d.totalGiftsReceived ?? 0),
          totalCommissionEarned: Number(d.totalCommissionEarned ?? 0),
          createdAtLabel: formatTimestamp(d.createdAt),
          createdAtMillis: Number(d.createdAtMillis ?? Date.now()),
        };
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'agencyMembers')
  );
}

export function subscribeAgencyCommissionStories(
  superAgentUid: string,
  memberType: 'AGENT' | 'HOST',
  onData: (stories: AgencyCommissionStoryRecord[]) => void
): Unsubscribe {
  // 30 days retention: filter records where timestampMillis >= Date.now() - 30 days
  const thirtyDaysAgoMillis = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const q = query(
    collection(db, 'agencyCommissions'),
    where('superAgentUid', '==', superAgentUid),
    where('memberType', '==', memberType),
    limit(300)
  );

  return listenWithRetry(
    q,
    (snap) => {
      const list: AgencyCommissionStoryRecord[] = [];
      snap.docs.forEach((dSnap) => {
        const d = dSnap.data();
        const tMillis = Number(d.timestampMillis ?? (d.createdAt ? d.createdAt.toMillis?.() : Date.now()));
        // Filter strictly within 30 days
        if (tMillis >= thirtyDaysAgoMillis) {
          list.push({
            id: dSnap.id,
            superAgentUid: String(d.superAgentUid),
            memberUid: String(d.memberUid),
            memberUsername: String(d.memberUsername ?? ''),
            memberDisplayName: String(d.memberDisplayName ?? ''),
            memberType: d.memberType ?? memberType,
            giftName: String(d.giftName ?? 'Gift'),
            giftPrice: Number(d.giftPrice ?? 0),
            commissionRate: Number(d.commissionRate ?? (memberType === 'AGENT' ? 0.05 : 0.10)),
            commissionAmount: Number(d.commissionAmount ?? 0),
            dateKey: String(d.dateKey ?? ''),
            timestampLabel: formatTimestamp(d.createdAt),
            timestampMillis: tMillis,
          });
        }
      });
      list.sort((a, b) => b.timestampMillis - a.timestampMillis);
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'agencyCommissions')
  );
}

// ==========================================
// ADMIN PANEL: platform management
// ==========================================

function mapUserDoc(d: DocumentData): UserProfile {
  return {
    uid: String(d.uid),
    platformId: String(d.platformId),
    username: String(d.username),
    displayName: String(d.displayName),
    bio: String(d.bio ?? ''),
    country: String(d.country ?? 'USA'),
    gender: (d.gender as GenderOption) ?? 'Prefer not to say',
    accountType: d.accountType,
    avatarColor: String(d.avatarColor ?? '#6366F1'),
    coverGradient: String(
      d.coverGradient ?? 'linear-gradient(135deg, #2E1065 0%, #1E3A8A 100%)'
    ),
    avatarUrl: d.avatarUrl ? String(d.avatarUrl) : undefined,
    coverUrl: d.coverUrl ? String(d.coverUrl) : undefined,
    followersCount: Number(d.followersCount ?? 0),
    followingCount: Number(d.followingCount ?? 0),
    visitorsCount: Number(d.visitorsCount ?? 0),
    isOnline: Boolean(d.isOnline ?? false),
    showPresence: Boolean(d.showPresence ?? true),
    lastActiveLabel: String(d.lastActiveLabel ?? 'Active'),
    isNewCreator: Boolean(d.isNewCreator ?? false),
    isSuspended: Boolean(d.isSuspended ?? false),
    frameId: d.frameId ? String(d.frameId) : undefined,
    giftedCoins: Number(d.giftedCoins ?? 0) || undefined,
    nameFrameId: d.nameFrameId ? String(d.nameFrameId) : undefined,
    ownedFrameIds: Array.isArray(d.ownedFrameIds)
      ? (d.ownedFrameIds as unknown[]).filter((id): id is string => typeof id === 'string')
      : undefined,
    ownedNameFrameIds: Array.isArray(d.ownedNameFrameIds)
      ? (d.ownedNameFrameIds as unknown[]).filter((id): id is string => typeof id === 'string')
      : undefined,
  };
}

export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'users'), limit(200)),
    (snapshot) => onData(snapshot.docs.map((s) => mapUserDoc(s.data()))),
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeAllWallets(
  onData: (wallets: AdminWalletSnapshot[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'wallets'), limit(200)),
    (snapshot) =>
      onData(
        snapshot.docs.map((s) => {
          const d = s.data();
          return {
            uid: String(d.uid ?? s.id),
            coinBalance: Number(d.coinBalance ?? 0),
            diamondBalance: Number(d.diamondBalance ?? 0),
            tradingCoinBalance: Number(d.tradingCoinBalance ?? 0),
          };
        })
      ),
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'wallets');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

function auditDocId(): string {
  return `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function auditFields(
  actor: UserProfile,
  action: string,
  targetId: string,
  detail: string
) {
  return {
    auditId: '',
    actorUid: actor.uid,
    actorUsername: clampStr(actor.username, 32),
    action: clampStr(action, 48),
    targetId: clampStr(targetId, 128),
    detail: clampStr(detail, 240),
    createdAt: serverTimestamp(),
  };
}

function addAudit(
  batch: ReturnType<typeof writeBatch>,
  actor: UserProfile,
  action: string,
  targetId: string,
  detail: string
): void {
  const auditId = auditDocId();
  batch.set(doc(db, 'adminAudit', auditId), {
    ...auditFields(actor, action, targetId, detail),
    auditId,
  });
}

async function commitInChunks(
  ops: ((batch: ReturnType<typeof writeBatch>) => void)[]
): Promise<void> {
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    ops.slice(i, i + 450).forEach((op) => op(batch));
    await batch.commit();
  }
}

export async function adminSetSuspended(
  actor: UserProfile,
  target: UserProfile,
  suspended: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    isSuspended: suspended,
    updatedAt: serverTimestamp(),
  });
  addAudit(
    batch,
    actor,
    suspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
    target.uid,
    `@${target.username} (${target.platformId})`
  );
  try {
    await batch.commit();
    mirrorUserToDirectory(target.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminDemoteToUser(
  actor: UserProfile,
  target: UserProfile
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    accountType: 'USER',
    updatedAt: serverTimestamp(),
  });
  addAudit(
    batch,
    actor,
    'DEMOTE_TO_USER',
    target.uid,
    `@${target.username} ${target.accountType} → USER`
  );
  try {
    await batch.commit();
    mirrorUserToDirectory(target.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminSetRole(
  actor: UserProfile,
  target: UserProfile,
  newRole: 'USER' | 'AGENT' | 'SP' | 'BD Agent'
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    accountType: newRole,
    updatedAt: serverTimestamp(),
  });
  addAudit(
    batch,
    actor,
    'UPDATE_ROLE',
    target.uid,
    `@${target.username} ${target.accountType} → ${newRole}`
  );
  try {
    await batch.commit();
    mirrorUserToDirectory(target.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

/**
 * One-off repair for the main BD Agent whose platform ID was provisioned as
 * the SP id (112200) by an older onboarding flow. Every BD Agent check in the
 * app and in firestore.rules keys off 111112, so the account could not save
 * BD-scoped changes. Admin-only (rules enforce it).
 */
export async function adminRepairBdAgentPlatformId(
  actor: UserProfile,
  target: UserProfile
): Promise<void> {
  if (target.accountType !== 'BD Agent') {
    throw new Error('Only a BD Agent account can be repaired.');
  }
  if (target.platformId === BD_AGENT_PLATFORM_ID) return;

  const clash = await getDocs(
    query(
      collection(db, 'users'),
      where('platformId', '==', BD_AGENT_PLATFORM_ID),
      limit(1)
    )
  );
  if (!clash.empty && clash.docs[0].id !== target.uid) {
    throw new Error(`Platform ID ${BD_AGENT_PLATFORM_ID} is already used by another account.`);
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    platformId: BD_AGENT_PLATFORM_ID,
    updatedAt: serverTimestamp(),
  });
  addAudit(
    batch,
    actor,
    'UPDATE_ROLE',
    target.uid,
    `BD Agent platform ID ${target.platformId} → ${BD_AGENT_PLATFORM_ID}`
  );
  try {
    await batch.commit();
    mirrorUserToDirectory(target.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminAdjustWallet(
  actor: UserProfile,
  targetUid: string,
  currency: 'COIN' | 'DIAMOND' | 'TRADING',
  direction: 'CREDIT' | 'DEBIT',
  amount: number,
  reason: string
): Promise<void> {
  const value = Math.floor(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Enter a valid amount.');
  }
  const field =
    currency === 'COIN'
      ? 'coinBalance'
      : currency === 'TRADING'
      ? 'tradingCoinBalance'
      : 'diamondBalance';
  const txId = `tx_admin_${Date.now()}_${targetUid.slice(0, 8)}`;
  const walletRef = doc(db, 'wallets', targetUid);
  const txRef = doc(db, 'wallets', targetUid, 'transactions', txId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      const cur = snap.exists() ? Number(snap.data()?.[field] ?? 0) : 0;
      const next = direction === 'CREDIT' ? cur + value : cur - value;
      if (next < 0) throw new Error('Insufficient balance for this deduction.');
      // merge-set creates the wallet when it is missing and updates otherwise.
      tx.set(
        walletRef,
        {
          uid: targetUid,
          [field]: next,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      tx.set(txRef, {
        transactionId: txId,
        uid: targetUid,
        currency,
        direction,
        amount: value,
        reason: clampStr(reason || `Admin ${direction.toLowerCase()}`, 160),
        counterparty: clampStr(`Admin @${actor.username}`, 64),
        idempotencyKey: clampStr(`admin_adjust_${targetUid}_${Date.now()}`, 128),
        createdAt: serverTimestamp(),
      });
    });
    // Audit log (best-effort, outside the transaction).
    const auditBatch = writeBatch(db);
    addAudit(
      auditBatch,
      actor,
      direction === 'CREDIT' ? 'GRANT_BALANCE' : 'DEDUCT_BALANCE',
      targetUid,
      `${direction} ${value.toLocaleString()} ${currency} - ${reason}`
    );
    await auditBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `wallets/${targetUid}`);
  }
}

export async function adminDeleteUserCascade(
  actor: UserProfile,
  target: UserProfile
): Promise<void> {
  try {
    const [txSnap, followsAsFollower, followsAsTarget, blocksAsBlocker, blocksAsBlocked] =
      await Promise.all([
        getDocs(collection(db, 'wallets', target.uid, 'transactions')),
        getDocs(query(collection(db, 'follows'), where('followerUid', '==', target.uid))),
        getDocs(query(collection(db, 'follows'), where('targetUid', '==', target.uid))),
        getDocs(query(collection(db, 'blocks'), where('blockerUid', '==', target.uid))),
        getDocs(query(collection(db, 'blocks'), where('blockedUid', '==', target.uid))),
      ]);

    const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
    const deleteRefs = [
      ...txSnap.docs.map((s) => s.ref),
      ...followsAsFollower.docs.map((s) => s.ref),
      ...followsAsTarget.docs.map((s) => s.ref),
      ...blocksAsBlocker.docs.map((s) => s.ref),
      ...blocksAsBlocked.docs.map((s) => s.ref),
      doc(db, 'wallets', target.uid),
      doc(db, 'userPrivate', target.uid),
      doc(db, 'usernames', target.username),
      doc(db, 'users', target.uid),
    ];
    deleteRefs.forEach((ref) => ops.push((batch) => batch.delete(ref)));
    ops.push((batch) =>
      addAudit(batch, actor, 'DELETE_USER', target.uid, `@${target.username} (${target.platformId}) + wallet, follows, blocks`)
    );
    await commitInChunks(ops);
    // Remove the Supabase read-model row so the deleted user does not linger
    // in directory/DM listings. Best effort: a failure never blocks deletion.
    await deleteUserDirectoryEntry(target.uid).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${target.uid}`);
  }
}

export async function adminForceEndRoom(
  actor: UserProfile,
  roomId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'liveRooms', roomId), {
    status: 'ENDED',
    updatedAt: serverTimestamp(),
  });
  addAudit(batch, actor, 'FORCE_END_ROOM', roomId, 'Admin ended the live room');
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveRooms/${roomId}`);
  }
}

export async function adminDeleteRoom(
  actor: UserProfile,
  roomId: string
): Promise<void> {
  try {
    const subcollections = ['seats', 'joinRequests', 'messages', 'rtc', 'guestRtc'];
    const snaps = await Promise.all(
      subcollections.map((sub) => getDocs(collection(db, 'liveRooms', roomId, sub)))
    );
    const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
    snaps.forEach((snap) =>
      snap.docs.forEach((s) => ops.push((batch) => batch.delete(s.ref)))
    );
    ops.push((batch) => batch.delete(doc(db, 'liveRooms', roomId)));
    ops.push((batch) => addAudit(batch, actor, 'DELETE_ROOM', roomId, 'Room + seats/messages/signaling deleted'));
    await commitInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `liveRooms/${roomId}`);
  }
}

export async function adminDeleteReport(
  actor: UserProfile,
  reportId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'reports', reportId));
  addAudit(batch, actor, 'DELETE_REPORT', reportId, 'Report removed from queue');
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}

export function subscribeAdminAudit(
  onData: (records: AdminAuditRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'adminAudit'), orderBy('createdAt', 'desc'), limit(60)),
    (snap) =>
      onData(
        snap.docs.map((s) => {
          const d = s.data();
          return {
            auditId: String(d.auditId ?? s.id),
            actorUid: String(d.actorUid ?? ''),
            actorUsername: String(d.actorUsername ?? ''),
            action: String(d.action ?? ''),
            targetId: String(d.targetId ?? ''),
            detail: String(d.detail ?? ''),
            timestampLabel: formatTimestamp(d.createdAt),
          };
        })
      ),
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'adminAudit');
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

function mapAnnouncement(id: string, d: DocumentData): AnnouncementRecord {
  return {
    announcementId: String(d.announcementId ?? id),
    title: String(d.title ?? ''),
    message: String(d.message ?? ''),
    status: d.status === 'ENDED' ? 'ENDED' : 'ACTIVE',
    createdByUsername: String(d.createdByUsername ?? ''),
    timestampLabel: formatTimestamp(d.createdAt),
  };
}

export function subscribeActiveAnnouncement(
  onData: (announcement: AnnouncementRecord | null) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'announcements'), where('status', '==', 'ACTIVE'), limit(1)),
    (snap) =>
      onData(snap.empty ? null : mapAnnouncement(snap.docs[0].id, snap.docs[0].data())),
    () => onData(null)
  );
}

export async function publishAnnouncement(
  actor: UserProfile,
  title: string,
  message: string
): Promise<void> {
  const cleanTitle = title.trim();
  const cleanMessage = message.trim();
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Title and message are required.');
  }
  try {
    const active = await getDocs(
      query(collection(db, 'announcements'), where('status', '==', 'ACTIVE'))
    );
    const announcementId = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const batch = writeBatch(db);
    active.docs.forEach((s) =>
      batch.update(s.ref, { status: 'ENDED', updatedAt: serverTimestamp() })
    );
    batch.set(doc(db, 'announcements', announcementId), {
      announcementId,
      title: clampStr(cleanTitle, 80),
      message: clampStr(cleanMessage, 300),
      status: 'ACTIVE',
      createdByUid: actor.uid,
      createdByUsername: clampStr(actor.username, 32),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    addAudit(batch, actor, 'PUBLISH_ANNOUNCEMENT', announcementId, cleanTitle);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function endAnnouncement(
  actor: UserProfile,
  announcementId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'announcements', announcementId), {
    status: 'ENDED',
    updatedAt: serverTimestamp(),
  });
  addAudit(batch, actor, 'END_ANNOUNCEMENT', announcementId, 'Announcement ended');
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${announcementId}`);
  }
}

// ---------------------------------------------------------------------------
// REWARD CENTER: daily check-in + daily tasks (Poppo-style), real coin credits
// ---------------------------------------------------------------------------

function defaultRewardProfile(uid: string): RewardProfile {
  return {
    uid,
    day: rewardDayKey(),
    checkInDate: '',
    streak: 0,
    watchSeconds: 0,
    giftsSent: 0,
    followsMade: 0,
    gamesPlayed: 0,
    claimed: [],
    boardSeconds: 0,
    activeMs: 0,
  };
}

function mapRewardProfile(d: DocumentSnapshot): RewardProfile {
  const data = d.data() ?? {};
  return {
    uid: d.id,
    day: String(data.day ?? ''),
    checkInDate: String(data.checkInDate ?? ''),
    streak: Number(data.streak ?? 0),
    watchSeconds: Number(data.watchSeconds ?? 0),
    giftsSent: Number(data.giftsSent ?? 0),
    followsMade: Number(data.followsMade ?? 0),
    gamesPlayed: Number(data.gamesPlayed ?? 0),
    claimed: Array.isArray(data.claimed) ? data.claimed.map(String) : [],
    boardSeconds: Number(data.boardSeconds ?? 0),
    activeMs: Number(data.activeMs ?? 0),
  };
}

export async function ensureRewardProfile(uid: string): Promise<void> {
  const ref = doc(db, 'rewardProfiles', uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, { ...defaultRewardProfile(uid), updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rewardProfiles/${uid}`);
  }
}

export function subscribeRewardProfile(
  uid: string,
  onData: (profile: RewardProfile | null) => void
): Unsubscribe {
  return listenWithRetry(
    doc(db, 'rewardProfiles', uid),
    (snap) => onData(snap.exists() ? mapRewardProfile(snap) : null),
    () => onData(null)
  );
}

// Best-effort progress tracking; never surfaces errors to the user.
export type RewardProgressField =
  | 'watchSeconds'
  | 'giftsSent'
  | 'followsMade'
  | 'gamesPlayed'
  | 'boardSeconds'
  | 'activeMs';

/**
 * Adds several progress counters in ONE transaction.
 *
 * The live-room flush used to fire three separate transactions at the same
 * document every 30s; each commit invalidated the others' read version,
 * producing a stream of failed-precondition retries in the logs (and extra
 * Supabase/Firestore traffic). One transaction per flush removes the race.
 */
export async function bumpRewardProgressMany(
  uid: string,
  updates: Partial<Record<RewardProgressField, number>>
): Promise<void> {
  const entries = Object.entries(updates).filter(
    (entry): entry is [RewardProgressField, number] =>
      Number.isFinite(entry[1]) && Number(entry[1]) > 0
  );
  if (entries.length === 0) return;
  const ref = doc(db, 'rewardProfiles', uid);
  const today = rewardDayKey();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const base = snap.exists() ? snap.data() : defaultRewardProfile(uid);
      const sameDay = base.day === today;
      const patch: DocumentData = {
        uid,
        day: today,
        checkInDate: String(base.checkInDate ?? ''),
        streak: Number(base.streak ?? 0),
        watchSeconds: sameDay ? Number(base.watchSeconds ?? 0) : 0,
        giftsSent: sameDay ? Number(base.giftsSent ?? 0) : 0,
        followsMade: sameDay ? Number(base.followsMade ?? 0) : 0,
        gamesPlayed: sameDay ? Number(base.gamesPlayed ?? 0) : 0,
        claimed: sameDay && Array.isArray(base.claimed) ? base.claimed : [],
        boardSeconds: sameDay ? Number(base.boardSeconds ?? 0) : 0,
        activeMs: sameDay ? Number(base.activeMs ?? 0) : 0,
        updatedAt: serverTimestamp(),
      };
      for (const [field, amount] of entries) {
        patch[field] = (sameDay ? Number(base[field] ?? 0) : 0) + amount;
      }
      tx.set(ref, patch);
    });
  } catch {
    // Progress tracking is best-effort; ignore failures silently.
  }
}

// Best-effort single-counter helper (kept for existing callers).
export async function bumpRewardProgress(
  uid: string,
  field: RewardProgressField,
  amount: number
): Promise<void> {
  await bumpRewardProgressMany(uid, { [field]: amount });
}

export async function fetchDailyRewardEarning(
  uid: string,
  day: string
): Promise<{ coinReward: number; diamondReward: number } | null> {
  const snap = await getDoc(doc(db, 'dailyRewardEarnings', `${uid}_${day}`));
  if (!snap.exists()) return null;
  return {
    coinReward: Number(snap.data().coinReward ?? 0),
    diamondReward: Number(snap.data().diamondReward ?? 0),
  };
}

export async function claimReward(
  uid: string,
  kind: 'checkin' | RewardTaskId
): Promise<{ amount: number; streak: number }> {
  const today = rewardDayKey();
  const key = `reward_${kind}_${today}`;
  await ensureRewardProfile(uid);

  const rpRef = doc(db, 'rewardProfiles', uid);
  const walletRef = doc(db, 'wallets', uid);
  const earningsRef = doc(db, 'dailyRewardEarnings', `${uid}_${today}`);
  let awarded = 0;
  let streakOut = 0;

  try {
    await runTransaction(db, async (tx) => {
      const [rpSnap, wSnap, earnSnap] = await Promise.all([
        tx.get(rpRef),
        tx.get(walletRef),
        tx.get(earningsRef),
      ]);
      if (!rpSnap.exists()) throw new Error('Reward profile not ready.');
      if (!wSnap.exists()) throw new Error('Wallet not initialized.');

      const rp = rpSnap.data();
      const sameDay = rp.day === today;
      const claimed: string[] =
        sameDay && Array.isArray(rp.claimed) ? rp.claimed.map(String) : [];
      if (claimed.includes(key)) throw new Error('Already claimed today.');

      // Rebuild a clean profile with only the allowed fields. Writing the full
      // document via set() drops any legacy/extra fields that would otherwise
      // make the rules' hasOnly() check reject every claim.
      const cleanProfile: DocumentData = {
        uid,
        day: today,
        checkInDate: String(rp.checkInDate ?? ''),
        streak: Number(rp.streak ?? 0),
        watchSeconds: sameDay ? Number(rp.watchSeconds ?? 0) : 0,
        giftsSent: sameDay ? Number(rp.giftsSent ?? 0) : 0,
        followsMade: sameDay ? Number(rp.followsMade ?? 0) : 0,
        gamesPlayed: sameDay ? Number(rp.gamesPlayed ?? 0) : 0,
        claimed: [...claimed, key],
        boardSeconds: sameDay ? Number(rp.boardSeconds ?? 0) : 0,
        activeMs: sameDay ? Number(rp.activeMs ?? 0) : 0,
      };

      let amount = 0;
      let reason = '';
      if (kind === 'checkin') {
        const yesterday = rewardDayKey(new Date(Date.now() - 86400000));
        const prevStreak = Number(rp.streak ?? 0);
        const streak =
          rp.checkInDate === yesterday ? (prevStreak >= 7 ? 1 : prevStreak + 1) : 1;
        amount = CHECK_IN_REWARDS[streak - 1];
        reason = `Daily Check-In Reward (Day ${streak})`;
        cleanProfile.checkInDate = today;
        cleanProfile.streak = streak;
        streakOut = streak;
      } else {
        const task = REWARD_TASKS.find((t) => t.id === kind);
        if (!task) throw new Error('Unknown reward task.');
        const progress = sameDay ? Number(rp[task.field] ?? 0) : 0;
        if (progress < task.goal) throw new Error('Task not completed yet.');
        amount = task.reward;
        reason = `Daily Task Reward: ${task.title}`;
        streakOut = Number(rp.streak ?? 0);
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Reward is not available.');
      }

      const coins = Number(wSnap.data().coinBalance ?? 0);
      tx.update(walletRef, {
        coinBalance: coins + amount,
        updatedAt: serverTimestamp(),
      });
      tx.set(rpRef, { ...cleanProfile, updatedAt: serverTimestamp() });

      // Per-day reward total feeds the 30-day agency reward sharing ledger.
      const earnData = earnSnap.exists() ? earnSnap.data() : {};
      tx.set(earningsRef, {
        uid,
        day: today,
        coinReward: Number(earnData.coinReward ?? 0) + amount,
        diamondReward: Number(earnData.diamondReward ?? 0),
        updatedAt: serverTimestamp(),
      });

      const txId = `tx_rw_${kind}_${uid.slice(0, 8)}_${today}`;
      tx.set(doc(db, 'wallets', uid, 'transactions', txId), {
        transactionId: txId,
        uid,
        currency: 'COIN',
        direction: 'CREDIT',
        amount,
        reason,
        counterparty: 'AddaBuzz Platform',
        idempotencyKey: key,
        createdAt: serverTimestamp(),
      });

      awarded = amount;
    });

    return { amount: awarded, streak: streakOut };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Already claimed')) throw error;
    if (error instanceof Error && error.message.startsWith('Task not completed')) throw error;
    if (error instanceof Error && error.message.startsWith('Reward profile')) throw error;
    if (error instanceof Error && error.message.startsWith('Wallet not')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `rewardProfiles/${uid}`);
    return { amount: 0, streak: 0 };
  }
}

// 15-DAY DEPOSIT VAULT — server-tracked principal + 10% Diamond reward
// Deposit for 15 days; at maturity 10% of the amount is credited to the
// Diamond balance automatically. The reward window stays open for 15 days.
// ---------------------------------------------------------------------------

export {
  DEPOSIT_TERM_DAYS,
  DEPOSIT_REWARD_WINDOW_DAYS,
  DEPOSIT_BONUS_PERCENT,
  DEPOSIT_MIN_AMOUNT,
  DEPOSIT_MAX_AMOUNT,
};

const DAY_MS = DEPOSIT_DAY_MS;

export interface DepositRecord {
  recordId: string;
  uid: string;
  amount: number;
  bonusPercent: number;
  rewardAmount: number;
  createdAt: number;
  maturesAt: number;
  rewardWindowEndsAt: number;
  rewardCredited: boolean;
  principalWithdrawn: boolean;
  /** Multi-Guest Broad Reward tier claim state. */
  tierClaimed: boolean;
  tierClaimAmount: number;
  /** Deposit term in days (15 for USER, 30 for SP / Agent / BD Agent). */
  termDays: number;
}

function tsToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function mapDepositRecord(d: DocumentSnapshot): DepositRecord {
  const data = d.data() ?? {};
  return {
    recordId: d.id,
    uid: String(data.uid ?? ''),
    amount: Number(data.amount ?? 0),
    bonusPercent: Number(data.bonusPercent ?? DEPOSIT_BONUS_PERCENT),
    rewardAmount: Number(data.rewardAmount ?? 0),
    createdAt: tsToMs(data.createdAt),
    maturesAt: tsToMs(data.maturesAt),
    rewardWindowEndsAt: tsToMs(data.rewardWindowEndsAt),
    rewardCredited: Boolean(data.rewardCredited ?? false),
    principalWithdrawn: Boolean(data.principalWithdrawn ?? false),
    tierClaimed: Boolean(data.tierClaimed ?? false),
    tierClaimAmount: Number(data.tierClaimAmount ?? 0),
    termDays: Number(data.termDays ?? DEPOSIT_TERM_DAYS),
  };
}

export function subscribeDepositRecords(
  uid: string,
  onData: (records: DepositRecord[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(
      collection(db, 'depositVaults', uid, 'records'),
      orderBy('createdAt', 'desc'),
      limit(50)
    ),
    (snap) => onData(snap.docs.map(mapDepositRecord)),
    () => onData([])
  );
}

export async function createDepositRecord(
  uid: string,
  amount: number,
  idempotencyKey: string
): Promise<string> {
  const recordId = gameTxDocId(idempotencyKey);
  const recordRef = doc(db, 'depositVaults', uid, 'records', recordId);
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'wallets', uid, 'transactions', recordId);
  const now = Date.now();
  const rewardAmount = computeDepositReward(amount, DEPOSIT_BONUS_PERCENT);

  try {
    // SP / Agent / BD Agent run the agency deposit term (30 days); USER runs
    // the standard term (15 days). The term is stored on the record so the
    // reward window, claim checks and UI all agree.
    const userSnap = await getDoc(doc(db, 'users', uid));
    const accountType = String(userSnap.data()?.accountType ?? 'USER');
    const termDays = depositTermDays(accountType);
    const maturesMs = now + termDays * DAY_MS;
    const rewardWindowEndsMs = maturesMs + termDays * DAY_MS;
    const [walletSnap, recordSnap, ledgerSnap] = await Promise.all([
      getDoc(walletRef),
      getDoc(recordRef),
      getDoc(txRef),
    ]);
    if (recordSnap.exists() || ledgerSnap.exists()) return recordId;
    if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
    const coins = Number(walletSnap.data().coinBalance ?? 0);
    if (coins < amount) {
      throw new Error(`Insufficient Coins (need ${amount.toLocaleString('en-US')}).`);
    }
    const batch = writeBatch(db);
    batch.update(walletRef, {
      coinBalance: increment(-amount),
      updatedAt: serverTimestamp(),
    });
    batch.set(recordRef, {
      uid,
      amount,
      bonusPercent: DEPOSIT_BONUS_PERCENT,
      rewardAmount,
      createdAt: serverTimestamp(),
      termDays,
      maturesAt: Timestamp.fromMillis(maturesMs),
      rewardWindowEndsAt: Timestamp.fromMillis(rewardWindowEndsMs),
      rewardCredited: false,
      principalWithdrawn: false,
      updatedAt: serverTimestamp(),
    });
    batch.set(txRef, {
      transactionId: recordId,
      uid,
      currency: 'COIN',
      direction: 'DEBIT',
      amount,
      reason: `${termDays}-Day Deposit`,
      idempotencyKey,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return recordId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Insufficient')) throw error;
    if (error instanceof Error && error.message.startsWith('Wallet not')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `depositVaults/${uid}`);
  }
}

// ============================================================================
// REFUND ALL ACTIVE DEPOSITS
// ============================================================================
/**
 * Refunds all active (non-withdrawn) deposits for a user.
 * - Closes each deposit by setting `principalWithdrawn: true`.
 * - Refunds the deposit `amount` back to the user's `coinBalance`.
 * - Creates a COIN transaction log for each refund (idempotent: duplicate calls
 *   are safe because `principalWithdrawn` is checked first).
 * - Returns a summary of the refund operation.
 *
 * Idempotency is enforced at the record level: if `principalWithdrawn` is already
 * `true` the deposit is skipped and no double-refund occurs.
 */
export async function refundAllActiveDeposits(
  uid: string,
  options?: { termDays?: number; onlyExpiredWindow?: boolean }
): Promise<{
  closedCount: number;
  totalRefundedCoins: number;
  refundTransactionIds: string[];
  failures: string[];
}> {
  // 1️⃣ Fetch all deposit records for this user (limited to most recent 50).
  const recordsRef = collection(db, 'depositVaults', uid, 'records');
  const snap = await getDocs(query(recordsRef, orderBy('createdAt', 'desc'), limit(50)));
  const nowMs = Date.now();
  const records = snap.docs.map(mapDepositRecord).filter(
    (r) =>
      !r.principalWithdrawn &&
      (options?.termDays === undefined || r.termDays === options.termDays) &&
      (!options?.onlyExpiredWindow || nowMs > r.rewardWindowEndsAt)
  );

  if (records.length === 0) {
    return { closedCount: 0, totalRefundedCoins: 0, refundTransactionIds: [], failures: [] };
  }

  // 2️⃣ Refund ONE record per transaction: the security rules bind the wallet
  // credit to a single record through `lastDepositEventId`, so several records
  // can never be summed into one wallet delta.
  const walletRef = doc(db, 'wallets', uid);
  const refundTransactionIds: string[] = [];
  const failures: string[] = [];
  let closedCount = 0;
  let totalRefundedCoins = 0;

  for (const record of records) {
    const recordRef = doc(db, 'depositVaults', uid, 'records', record.recordId);
    // Same ledger key as the normal principal withdraw: whichever path runs
    // first wins, the other becomes a no-op (never a double refund).
    const ledgerKey = `depw_${record.recordId}`;
    const ledgerId = gameTxDocId(ledgerKey);
    const ledgerRef = doc(db, 'wallets', uid, 'transactions', ledgerId);
    let refunded = false;
    try {
      await runTransaction(db, async (tx) => {
        refunded = false;
        const [walletSnap, recordSnap, ledgerSnap] = await Promise.all([
          tx.get(walletRef),
          tx.get(recordRef),
          tx.get(ledgerRef),
        ]);
        if (ledgerSnap.exists() || !recordSnap.exists()) return;
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
        const recordData = recordSnap.data();
        if (recordData.principalWithdrawn === true) return;
        const amount = Number(recordData.amount ?? 0);
        if (amount <= 0) return;
        const coins = Number(walletSnap.data().coinBalance ?? 0);

        tx.update(walletRef, {
          coinBalance: coins + amount,
          lastDepositEventId: record.recordId,
          updatedAt: serverTimestamp(),
        });
        tx.update(recordRef, { principalWithdrawn: true, updatedAt: serverTimestamp() });
        tx.set(ledgerRef, {
          transactionId: ledgerId,
          uid,
          currency: 'COIN',
          direction: 'CREDIT',
          amount,
          reason: clampStr(
            `Deposit principal refund (${Number(recordData.termDays ?? 15)}-day term)`,
            160
          ),
          idempotencyKey: ledgerKey,
          createdAt: serverTimestamp(),
        });
        refunded = true;
      });
      if (refunded) {
        closedCount += 1;
        totalRefundedCoins += record.amount;
        refundTransactionIds.push(ledgerId);
      }
    } catch (error) {
      failures.push(
        `${record.recordId}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  return { closedCount, totalRefundedCoins, refundTransactionIds, failures };
}

// Credits the 10% Diamond reward for a matured deposit. Idempotent: the
// rewardCredited flag and the ledger doc make replays a no-op.
export async function claimDepositReward(
  uid: string,
  recordId: string
): Promise<number> {
  const recordRef = doc(db, 'depositVaults', uid, 'records', recordId);
  const walletRef = doc(db, 'wallets', uid);
  const ledgerKey = `depr_${recordId}`;
  const ledgerRef = doc(db, 'wallets', uid, 'transactions', gameTxDocId(ledgerKey));
  let credited = 0;
  let lastError: unknown;

  for (let attempt = 1; attempt <= GAME_TX_MAX_ATTEMPTS; attempt += 1) {
    try {
      await runTransaction(db, async (tx) => {
        const [recordSnap, walletSnap, ledgerSnap] = await Promise.all([
          tx.get(recordRef),
          tx.get(walletRef),
          tx.get(ledgerRef),
        ]);
        if (ledgerSnap.exists()) return;
        if (!recordSnap.exists()) throw new Error('Deposit record not found.');
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');

        const record = recordSnap.data();
        if (Boolean(record.rewardCredited)) return;
        const now = Date.now();
        if (now < tsToMs(record.maturesAt)) throw new Error('Deposit has not matured yet.');
        if (now > tsToMs(record.rewardWindowEndsAt)) {
          throw new Error('Deposit reward window has expired.');
        }
        const rewardAmount = Number(record.rewardAmount ?? 0);
        if (rewardAmount <= 0) return;

        const diamonds = Number(walletSnap.data().diamondBalance ?? 0);
        tx.update(walletRef, {
          diamondBalance: diamonds + rewardAmount,
          lastDepositEventId: recordId,
          updatedAt: serverTimestamp(),
        });
        tx.update(recordRef, { rewardCredited: true, updatedAt: serverTimestamp() });
        tx.set(ledgerRef, {
          transactionId: gameTxDocId(ledgerKey),
          uid,
          currency: 'DIAMOND',
          direction: 'CREDIT',
          amount: rewardAmount,
          reason: `${DEPOSIT_TERM_DAYS}-Day Deposit Reward (10%)`,
          idempotencyKey: ledgerKey,
          createdAt: serverTimestamp(),
        });
        credited = rewardAmount;
      });
      if (credited > 0) {
        // Tier claim runs in its own bounded transaction: a failure here must
        // never roll back the 10% reward that was just credited.
        await claimDepositTierReward(uid, recordId).catch(() => undefined);
      }
      return credited;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.startsWith('Deposit record') ||
          error.message.startsWith('Wallet not') ||
          error.message.startsWith('Deposit has not') ||
          error.message.startsWith('Deposit reward window'))
      ) {
        throw error;
      }
      lastError = error;
      if (!isOptimisticWriteError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `depositVaults/${uid}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, GAME_TX_RETRY_DELAY_MS * attempt));
  }
  handleFirestoreError(lastError, OperationType.WRITE, `depositVaults/${uid}`);
}

// Tier claim (3,000 / 7,000 / 15,000 Diamonds) for a credited deposit. Every
// condition is read from data the owner can already access: accumulated
// deposit records, own gift credits and the daily activity counters on the
// reward profile. The rules bound the credited amount to the published table.
async function claimDepositTierReward(uid: string, recordId: string): Promise<number> {
  const recordRef = doc(db, 'depositVaults', uid, 'records', recordId);
  const walletRef = doc(db, 'wallets', uid);
  const rpRef = doc(db, 'rewardProfiles', uid);
  const ledgerKey = `dpr2_${recordId}`;
  const ledgerRef = doc(db, 'wallets', uid, 'transactions', gameTxDocId(ledgerKey));

  const [recordsSnap, giftSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'depositVaults', uid, 'records'), orderBy('createdAt', 'desc'), limit(50))
    ),
    getDocs(
      query(collection(db, 'wallets', uid, 'transactions'), orderBy('createdAt', 'desc'), limit(200))
    ),
  ]);
  const records = recordsSnap.docs.map(mapDepositRecord);
  const accumulatedDeposit = records
    .filter((record) => !record.principalWithdrawn)
    .reduce((sum, record) => sum + record.amount, 0);
  const sinceMs = records.reduce(
    (min, record) => (record.createdAt && (min === 0 || record.createdAt < min) ? record.createdAt : min),
    0
  );
  let giftDiamondsReceived = 0;
  for (const giftDoc of giftSnap.docs) {
    const data = giftDoc.data();
    if (data.currency !== 'DIAMOND' || data.direction !== 'CREDIT') continue;
    if (!String(data.idempotencyKey ?? '').startsWith('gift_')) continue;
    const created = tsToMs(data.createdAt);
    if (sinceMs && created && created < sinceMs) continue;
    giftDiamondsReceived += Number(data.amount ?? 0);
  }

  let claimedAmount = 0;
  await runTransaction(db, async (tx) => {
    const [recordSnap, walletSnap, rpSnap, ledgerSnap] = await Promise.all([
      tx.get(recordRef),
      tx.get(walletRef),
      tx.get(rpRef),
      tx.get(ledgerRef),
    ]);
    if (ledgerSnap.exists() || !recordSnap.exists() || !walletSnap.exists()) return;
    const record = recordSnap.data();
    if (Boolean(record.tierClaimed) || !Boolean(record.rewardCredited)) return;
    const rp = rpSnap.exists() ? rpSnap.data() : {};
    const amount = depositTierClaim({
      accumulatedDeposit,
      giftDiamondsReceived,
      boardMinutes: Math.floor(Number(rp.boardSeconds ?? 0) / 60),
      activeMsLast24h: Number(rp.activeMs ?? 0),
    });
    if (amount <= 0) return;
    const diamonds = Number(walletSnap.data().diamondBalance ?? 0);
    tx.update(walletRef, {
      diamondBalance: diamonds + amount,
      lastDepositEventId: recordId,
      updatedAt: serverTimestamp(),
    });
    tx.update(recordRef, {
      tierClaimed: true,
      tierClaimAmount: amount,
      updatedAt: serverTimestamp(),
    });
    tx.set(ledgerRef, {
      transactionId: gameTxDocId(ledgerKey),
      uid,
      currency: 'DIAMOND',
      direction: 'CREDIT',
      amount,
      reason: `${DEPOSIT_TERM_DAYS}-Day Deposit Tier Reward`,
      idempotencyKey: ledgerKey,
      createdAt: serverTimestamp(),
    });
    claimedAmount = amount;
  });
  return claimedAmount;
}

// Returns the principal to the Coin balance. Withdrawing before maturity
// forfeits the Diamond reward.
export async function withdrawDepositPrincipal(
  uid: string,
  recordId: string
): Promise<{ amount: number; forfeitedReward: boolean }> {
  const recordRef = doc(db, 'depositVaults', uid, 'records', recordId);
  const walletRef = doc(db, 'wallets', uid);
  const ledgerKey = `depw_${recordId}`;
  const ledgerRef = doc(db, 'wallets', uid, 'transactions', gameTxDocId(ledgerKey));
  let payout = 0;
  let forfeited = false;
  let lastError: unknown;

  for (let attempt = 1; attempt <= GAME_TX_MAX_ATTEMPTS; attempt += 1) {
    try {
      await runTransaction(db, async (tx) => {
        const [recordSnap, walletSnap, ledgerSnap] = await Promise.all([
          tx.get(recordRef),
          tx.get(walletRef),
          tx.get(ledgerRef),
        ]);
        if (ledgerSnap.exists()) return;
        if (!recordSnap.exists()) throw new Error('Deposit record not found.');
        if (!walletSnap.exists()) throw new Error('Wallet not initialized.');

        const record = recordSnap.data();
        if (Boolean(record.principalWithdrawn)) throw new Error('Principal already withdrawn.');

        const amount = Number(record.amount ?? 0);
        const matured = Date.now() >= tsToMs(record.maturesAt);
        const coins = Number(walletSnap.data().coinBalance ?? 0);

        tx.update(walletRef, {
          coinBalance: coins + amount,
          lastDepositEventId: recordId,
          updatedAt: serverTimestamp(),
        });
        if (matured) {
          tx.update(recordRef, { principalWithdrawn: true, updatedAt: serverTimestamp() });
        } else {
          tx.update(recordRef, {
            principalWithdrawn: true,
            rewardCredited: true,
            updatedAt: serverTimestamp(),
          });
        }
        tx.set(ledgerRef, {
          transactionId: gameTxDocId(ledgerKey),
          uid,
          currency: 'COIN',
          direction: 'CREDIT',
          amount,
          reason: matured ? 'Deposit Principal (Matured)' : 'Deposit Principal (Early)',
          idempotencyKey: ledgerKey,
          createdAt: serverTimestamp(),
        });
        payout = amount;
        forfeited = !matured;
      });
      return { amount: payout, forfeitedReward: forfeited };
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.startsWith('Deposit record') ||
          error.message.startsWith('Wallet not') ||
          error.message.startsWith('Principal already'))
      ) {
        throw error;
      }
      lastError = error;
      if (!isOptimisticWriteError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `depositVaults/${uid}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, GAME_TX_RETRY_DELAY_MS * attempt));
  }
  handleFirestoreError(lastError, OperationType.WRITE, `depositVaults/${uid}`);
}

// ---------------------------------------------------------------------------
// AGENCY DAILY REWARD SHARING — 30-day deposit qualified 10% shares
// A Super Agent (800,000 coin deposit) earns 10% of the daily rewards of the
// Agents and Hosts under it; an Agent (600,000 coin deposit) earns 10% of the
// daily rewards of its Hosts. Only days fully inside the 30-day validity
// window of a qualifying deposit are shared. Each share is a deterministic
// document (one per owner/day/source) so re-runs never double-pay.
// ---------------------------------------------------------------------------

export {
  AGENCY_SHARE_PERCENT,
  AGENCY_SHARE_VALIDITY_DAYS,
  AGENCY_SHARE_SP_DEPOSIT,
  AGENCY_SHARE_AGENT_DEPOSIT,
};
export type { AgencyShareRole };
export const REWARD_SHARE_PREFIX = 'rs_';

const AGENCY_SHARE_DAY_MS = DEPOSIT_DAY_MS;

export type AgencyShareSourceRole = 'AGENT' | 'HOST';

export interface DailyRewardEarningRecord {
  uid: string;
  day: string;
  coinReward: number;
  diamondReward: number;
}

export interface AgencyRewardSharePayout {
  shareId: string;
  recipientUid: string;
  recipientRole: AgencyShareRole;
  sourceUid: string;
  sourceRole: AgencyShareSourceRole;
  sourceUsername: string;
  sourceDisplayName: string;
  day: string;
  baseCoin: number;
  baseDiamond: number;
  shareCoin: number;
  shareDiamond: number;
  depositRecordId: string;
  windowStartMs: number;
  windowEndMs: number;
  timestampLabel: string;
  createdAtMs: number;
}

export interface AgencyRewardShareStatus {
  role: AgencyShareRole | null;
  threshold: number;
  qualifies: boolean;
  depositRecordId: string;
  windowStartMs: number;
  windowEndMs: number;
  daysRemaining: number;
}

export interface AgencyRewardShareSettlement {
  settled: boolean;
  reason: string;
  payoutCount: number;
  paidCoins: number;
  paidDiamonds: number;
  memberCount: number;
  windowStartMs: number;
  windowEndMs: number;
}

interface AgencyShareMember {
  uid: string;
  role: AgencyShareSourceRole;
  username: string;
  displayName: string;
}

function agencyShareRole(user: UserProfile | null | undefined): AgencyShareRole | null {
  if (!user) return null;
  if (user.accountType === 'SP') return 'SP';
  if (user.accountType === 'AGENT') return 'AGENT';
  return null;
}

function agencyShareThreshold(role: AgencyShareRole): number {
  return getAgencyShareThreshold(role);
}

function agencyShareWindowEnd(record: DepositRecord): number {
  return agencyShareWindowEndMs(record.createdAt);
}

function localDayStartMs(day: string): number {
  const [year, month, datePart] = day.split('-').map((part) => parseInt(part, 10));
  if (!year || !month || !datePart) return 0;
  return new Date(year, month - 1, datePart).getTime();
}

function completedShareDays(): string[] {
  const days: string[] = [];
  for (let offset = 1; offset <= AGENCY_SHARE_VALIDITY_DAYS; offset += 1) {
    days.push(rewardDayKey(new Date(Date.now() - offset * AGENCY_SHARE_DAY_MS)));
  }
  return days;
}

async function fetchAgencyShareDeposits(uid: string): Promise<DepositRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, 'depositVaults', uid, 'records'),
      orderBy('createdAt', 'desc'),
      limit(50)
    )
  );
  return snap.docs.map(mapDepositRecord).filter((record) => !record.principalWithdrawn);
}

function addAgencyShareMember(
  members: Map<string, AgencyShareMember>,
  ownerUid: string,
  data: DocumentData
) {
  const uid = String(data.uid ?? '');
  if (!uid || uid === ownerUid || members.has(uid)) return;
  const isHost = Boolean(data.isHost ?? false);
  const accountType = String(data.accountType ?? 'USER');
  const role: AgencyShareSourceRole | null = isHost
    ? 'HOST'
    : accountType === 'AGENT'
      ? 'AGENT'
      : null;
  if (!role) return;
  members.set(uid, {
    uid,
    role,
    username: String(data.username ?? ''),
    displayName: String(data.displayName ?? data.username ?? ''),
  });
}

async function resolveAgencyShareMembers(
  owner: UserProfile,
  role: AgencyShareRole
): Promise<AgencyShareMember[]> {
  const members = new Map<string, AgencyShareMember>();
  const usersRef = collection(db, 'users');

  const loadByField = async (field: 'superAgentUid' | 'hostAgencyUid', uid: string) => {
    const snap = await getDocs(
      query(
        usersRef,
        where(field, '==', uid),
        where('isSuspended', '==', false),
        limit(200)
      )
    );
    snap.docs.forEach((memberSnap) =>
      addAgencyShareMember(members, owner.uid, memberSnap.data())
    );
  };

  await loadByField('superAgentUid', owner.uid);
  await loadByField('hostAgencyUid', owner.uid);

  if (role === 'SP') {
    // Hosts under the Super Agent's own Agents share with the Super Agent too.
    const agentUids = Array.from(members.values())
      .filter((member) => member.role === 'AGENT')
      .map((member) => member.uid);
    for (const agentUid of agentUids) {
      await loadByField('hostAgencyUid', agentUid);
    }
  } else {
    // An Agent only shares their Hosts, never other Agents.
    for (const [uid, member] of members) {
      if (member.role !== 'HOST') members.delete(uid);
    }
  }

  return Array.from(members.values()).filter(
    (member) => member.role === 'HOST' || role === 'SP'
  );
}

// ---------------------------------------------------------------------------
// Commission Reward (SP / Agent, 30-day term)
// ---------------------------------------------------------------------------

export interface CommissionRewardDoc {
  ownerUid: string;
  role: 'SP' | 'AGENT';
  accumulatedDeposit: number;
  tierLevel: number;
  startedAt: Date | null;
  termEndsAt: Date | null;
  status: 'ACTIVE' | 'CLOSED';
}

function mapCommissionReward(d: DocumentData): CommissionRewardDoc {
  return {
    ownerUid: String(d.ownerUid ?? ''),
    role: (d.role as 'SP' | 'AGENT') ?? 'AGENT',
    accumulatedDeposit: Number(d.accumulatedDeposit ?? 0),
    tierLevel: Number(d.tierLevel ?? 0),
    startedAt: d.startedAt instanceof Timestamp ? d.startedAt.toDate() : null,
    termEndsAt: d.termEndsAt instanceof Timestamp ? d.termEndsAt.toDate() : null,
    status: (d.status as 'ACTIVE' | 'CLOSED') ?? 'ACTIVE',
  };
}

export function subscribeCommissionReward(
  uid: string,
  onData: (reward: CommissionRewardDoc | null) => void
): Unsubscribe {
  return listenWithRetry(
    doc(db, 'commissionRewards', uid),
    (snap) => onData(snap.exists() ? mapCommissionReward(snap.data()) : null),
    () => onData(null)
  );
}

/**
 * Starts (or restarts after the term ended) the caller's Commission Reward.
 * The rules reject a second write while the 30-day term is still running, so
 * the "one at a time" rule is enforced server-side.
 */
export async function startCommissionReward(
  user: UserProfile,
  depositRecords: DepositRecord[]
): Promise<void> {
  const ref = doc(db, 'commissionRewards', user.uid);

  // Wrap everything in a transaction so concurrent calls cannot overwrite
  // an active 30-day term and we always work with the latest server state.
  await runTransaction(db, async (tx) => {
    // 1. Role check: only SP and Agent accounts may open a Commission Reward.
    if (user.accountType !== 'SP' && user.accountType !== 'AGENT') {
      throw new Error('Commission Reward is only for SP and Agent accounts.');
    }
    const role = user.accountType === 'SP' ? 'SP' : 'AGENT';

    // 2. Deposit verification: only sum verified, completed deposits that
    //    (a) belong to this user's UID, (b) have not been withdrawn, (c) have
    //        not already been reward‑credited, and (d) fall within allowed
    //        amount bounds.  Unverified/mismatched records are silently skipped.
    const verifiedDeposits = depositRecords.filter(
      (r) =>
        r.uid === user.uid &&
        !r.principalWithdrawn &&
        !r.rewardCredited &&
        r.amount > 0 &&
        r.amount >= DEPOSIT_MIN_AMOUNT &&
        r.amount <= DEPOSIT_MAX_AMOUNT
    );
    const accumulatedDeposit = verifiedDeposits.reduce(
      (sum, r) => sum + r.amount,
      0
    );
    const tierLevel = agencyTierLevel(role, accumulatedDeposit);

    if (tierLevel === 0) {
      const min = role === 'SP' ? 800000 : 600000;
      throw new Error(
        `Deposit ${min.toLocaleString('en-US')} Coins to unlock the Commission Reward.`
      );
    }

    // 3. Active-term guard: read the current document (if any) inside the txn.
    const snap = await tx.get(ref);
    const existing = snap.exists() ? snap.data() : null;
    const nowMs = Date.now();
    if (existing) {
      const endMs = existing.termEndsAt instanceof Timestamp ? existing.termEndsAt.toMillis() : 0;
      if (endMs > nowMs) throw new Error('Your Commission Reward term is still running.');
    }

    // 4. Write the CommissionRewardDoc – schema is preserved exactly.
    tx.set(ref, {
      ownerUid: user.uid,
      role,
      accumulatedDeposit,
      tierLevel,
      startedAt: Timestamp.fromMillis(nowMs),
      termEndsAt: Timestamp.fromMillis(commissionRewardTermEndMs(nowMs)),
      status: 'ACTIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

/** Pays the 30-day maturity: 10% of the accumulated deposit, in Diamonds. */
export async function claimCommissionRewardMaturity(
  user: UserProfile
): Promise<{ diamonds: number }> {
  const ref = doc(db, 'commissionRewards', user.uid);
  const walletRef = doc(db, 'wallets', user.uid);
  const ledgerKey = `crw_${user.uid}`;
  const ledgerRef = doc(db, 'wallets', user.uid, 'transactions', ledgerKey);

  const reward = await getDoc(ref);
  if (!reward.exists()) throw new Error('No Commission Reward found.');
  const data = reward.data();
  if (data.status === 'CLOSED') throw new Error('Commission Reward already settled.');
  const endMs = data.termEndsAt instanceof Timestamp ? data.termEndsAt.toMillis() : 0;
  if (Date.now() < endMs) throw new Error('The 30-day term has not ended yet.');

  const diamonds = commissionRewardMaturityDiamonds(Number(data.accumulatedDeposit ?? 0));
  if (diamonds <= 0) throw new Error('Nothing to claim.');

  const existing = await getDoc(ledgerRef);
  if (existing.exists()) {
    await setDoc(ref, { status: 'CLOSED', updatedAt: serverTimestamp() }, { merge: true });
    throw new Error('Commission Reward already settled.');
  }

  await runTransaction(db, async (tx) => {
    const [walletSnap, ledgerSnap, rewardSnap] = await Promise.all([
      tx.get(walletRef),
      tx.get(ledgerRef),
      tx.get(ref),
    ]);
    if (ledgerSnap.exists() || !walletSnap.exists() || !rewardSnap.exists()) return;
    const cur = Number(walletSnap.data().diamondBalance ?? 0);
    tx.update(walletRef, {
      diamondBalance: cur + diamonds,
      updatedAt: serverTimestamp(),
    });
    tx.update(ref, { status: 'CLOSED', updatedAt: serverTimestamp() });
    tx.set(ledgerRef, {
      transactionId: ledgerKey,
      uid: user.uid,
      currency: 'DIAMOND',
      direction: 'CREDIT',
      amount: diamonds,
      reason: 'Commission Reward (30-day) maturity',
      counterparty: 'AddaBuzz Platform',
      idempotencyKey: ledgerKey,
      createdAt: serverTimestamp(),
    });
  });

  return { diamonds };
}

// ---------------------------------------------------------------------------
// Multi-Guest Broad Reward lock (SP / Agent / User, 15-day term)
// ---------------------------------------------------------------------------

export interface MultiGuestRewardDoc {
  uid: string;
  depositRecordId: string;
  tierAmount: number;
  startedAt: Date | null;
  termEndsAt: Date | null;
  status: 'ACTIVE' | 'CLOSED';
}

function mapMultiGuestReward(d: DocumentData): MultiGuestRewardDoc {
  return {
    uid: String(d.uid ?? ''),
    depositRecordId: String(d.depositRecordId ?? ''),
    tierAmount: Number(d.tierAmount ?? 0),
    startedAt: d.startedAt instanceof Timestamp ? d.startedAt.toDate() : null,
    termEndsAt: d.termEndsAt instanceof Timestamp ? d.termEndsAt.toDate() : null,
    status: (d.status as 'ACTIVE' | 'CLOSED') ?? 'ACTIVE',
  };
}

export function subscribeMultiGuestReward(
  uid: string,
  onData: (reward: MultiGuestRewardDoc | null) => void
): Unsubscribe {
  return listenWithRetry(
    doc(db, 'multiGuestRewards', uid),
    (snap) => onData(snap.exists() ? mapMultiGuestReward(snap.data()) : null),
    () => onData(null)
  );
}

/**
 * Marks the Multi-Guest Broad Reward as taken for a matured deposit.
 * The rules reject the write while the previous 15-day term is running.
 */
export async function takeMultiGuestReward(
  user: UserProfile,
  record: DepositRecord
): Promise<void> {
  if (record.uid !== user.uid) throw new Error('This deposit is not yours.');
  if (user.accountType !== 'USER') {
    throw new Error('Multi-Guest Broad Reward is only for User / Host accounts.');
  }
  if (record.principalWithdrawn) throw new Error('This deposit is closed.');

  // Tier comes from the ACCUMULATED active deposits (2L / 5L / 10L), not from
  // a single record's claim amount - the pack and the deposit tier reward are
  // independent.
  const vaultSnap = await getDocs(
    query(collection(db, 'depositVaults', user.uid, 'records'), limit(50))
  );
  const accumulatedDeposit = vaultSnap.docs
    .map(mapDepositRecord)
    .filter((r) => !r.principalWithdrawn)
    .reduce((sum, r) => sum + r.amount, 0);
  const packTier = multiGuestTier(accumulatedDeposit);
  if (!packTier) {
    throw new Error('Deposit at least 2,00,000 Coins to unlock a Broad Reward tier.');
  }

  const ref = doc(db, 'multiGuestRewards', user.uid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const endMs =
      existing.data().termEndsAt instanceof Timestamp
        ? (existing.data().termEndsAt as Timestamp).toMillis()
        : 0;
    if (endMs > Date.now()) {
      throw new Error('One Multi-Guest Broad Reward at a time — finish the current term first.');
    }
  }

  const nowMs = Date.now();
  await setDoc(ref, {
    uid: user.uid,
    depositRecordId: record.recordId,
    tierAmount: packTier.deposit,
    startedAt: Timestamp.fromMillis(nowMs),
    termEndsAt: Timestamp.fromMillis(nowMs + MULTI_GUEST_TERM_DAYS * DAY_MS),
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Multi-Guest Broad Reward: daily Diamond claim + maturity settlement
// ---------------------------------------------------------------------------

export interface MultiGuestDailyClaim {
  claimId: string;
  uid: string;
  day: string;
  tierAmount: number;
  claimDiamonds: number;
  boardSeconds: number;
  giftDiamonds: number;
  depositRecordId: string;
  createdAt: number;
}

function mapMultiGuestDailyClaim(d: DocumentSnapshot): MultiGuestDailyClaim {
  const data = d.data() ?? {};
  return {
    claimId: d.id,
    uid: String(data.uid ?? ''),
    day: String(data.day ?? ''),
    tierAmount: Number(data.tierAmount ?? 0),
    claimDiamonds: Number(data.claimDiamonds ?? 0),
    boardSeconds: Number(data.boardSeconds ?? 0),
    giftDiamonds: Number(data.giftDiamonds ?? 0),
    depositRecordId: String(data.depositRecordId ?? ''),
    createdAt: tsToMs(data.createdAt),
  };
}

export function subscribeMultiGuestDailyClaims(
  uid: string,
  onData: (claims: MultiGuestDailyClaim[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(collection(db, 'multiGuestDailyClaims'), where('uid', '==', uid), limit(31)),
    (snap) => onData(snap.docs.map(mapMultiGuestDailyClaim)),
    () => onData([])
  );
}

/**
 * Claims today's Multi-Guest Broad Reward Diamonds.
 * Conditions: an active 15-day pack, 3 hours on a multi-guest board today,
 * and the tier's gift requirement. One claim per day (receipt doc).
 */
/** Sum of DIAMOND gift credits received today - the exact metric the
 *  Multi-Guest daily claim and its UI progress use. */
export async function fetchTodayGiftDiamonds(uid: string): Promise<number> {
  const dayStartMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`) || 0;
  const snap = await getDocs(
    query(collection(db, 'wallets', uid, 'transactions'), orderBy('createdAt', 'desc'), limit(200))
  );
  let sum = 0;
  for (const giftDoc of snap.docs) {
    const data = giftDoc.data();
    if (data.currency !== 'DIAMOND' || data.direction !== 'CREDIT') continue;
    if (!String(data.idempotencyKey ?? '').startsWith('gift_')) continue;
    const created = tsToMs(data.createdAt);
    if (dayStartMs && created && created < dayStartMs) continue;
    sum += Number(data.amount ?? 0);
  }
  return sum;
}

export async function claimMultiGuestDailyReward(
  user: UserProfile,
  record: DepositRecord
): Promise<{ claimDiamonds: number }> {
  if (record.uid !== user.uid) throw new Error('This deposit is not yours.');
  if (user.accountType !== 'USER') {
    throw new Error('Multi-Guest Broad Reward is only for User / Host accounts.');
  }

  const day = rewardDayKey();
  const claimId = `${user.uid}_${day}`;
  const claimRef = doc(db, 'multiGuestDailyClaims', claimId);
  const walletRef = doc(db, 'wallets', user.uid);
  const rpRef = doc(db, 'rewardProfiles', user.uid);
  const packRef = doc(db, 'multiGuestRewards', user.uid);
  const recordRef = doc(db, 'depositVaults', user.uid, 'records', record.recordId);
  // The same doc the agency-share settlement reads: adding the claimed
  // Diamonds here is what makes the SP/Agent 10% share computable.
  const earningsRef = doc(db, 'dailyRewardEarnings', `${user.uid}_${day}`);

  // Accumulated deposit (vault) and today's gift diamonds (wallet ledger) are
  // read before the transaction; the transaction itself only reads its refs.
  const [vaultSnap, giftSnap] = await Promise.all([
    getDocs(query(collection(db, 'depositVaults', user.uid, 'records'), limit(50))),
    getDocs(
      query(collection(db, 'wallets', user.uid, 'transactions'), orderBy('createdAt', 'desc'), limit(200))
    ),
  ]);
  const accumulatedDeposit = vaultSnap.docs
    .map(mapDepositRecord)
    .filter((r) => !r.principalWithdrawn)
    .reduce((sum, r) => sum + r.amount, 0);
  const dayStartMs = Date.parse(`${day}T00:00:00Z`) || 0;
  let giftDiamondsReceived = 0;
  for (const giftDoc of giftSnap.docs) {
    const data = giftDoc.data();
    if (data.currency !== 'DIAMOND' || data.direction !== 'CREDIT') continue;
    if (!String(data.idempotencyKey ?? '').startsWith('gift_')) continue;
    const created = tsToMs(data.createdAt);
    if (dayStartMs && created && created < dayStartMs) continue;
    giftDiamondsReceived += Number(data.amount ?? 0);
  }

  let claimDiamonds = 0;
  await runTransaction(db, async (tx) => {
    // ALL reads first.
    const [claimSnap, walletSnap, rpSnap, packSnap, recordSnap, earnSnap] = await Promise.all([
      tx.get(claimRef),
      tx.get(walletRef),
      tx.get(rpRef),
      tx.get(packRef),
      tx.get(recordRef),
      tx.get(earningsRef),
    ]);
    if (claimSnap.exists()) throw new Error('Today\'s Broad Reward has already been claimed.');
    if (!walletSnap.exists()) throw new Error('Wallet not initialized.');
    if (!recordSnap.exists()) throw new Error('Deposit record not found.');
    if (!packSnap.exists()) throw new Error('No active Multi-Guest Broad Reward pack.');

    const pack = packSnap.data();
    if (!multiGuestPackLocked(tsToMs(pack.termEndsAt), Date.now())) {
      throw new Error('The Multi-Guest Broad Reward pack is not active.');
    }
    if (String(pack.depositRecordId ?? '') !== record.recordId) {
      throw new Error('This deposit does not belong to the active pack.');
    }

    const rp = rpSnap.exists() ? rpSnap.data() : {};
    const boardSeconds = Math.floor(Number(rp.boardSeconds ?? 0));
    const flooredGiftDiamonds = Math.floor(giftDiamondsReceived);
    const result = multiGuestDailyEligibility({
      accumulatedDeposit,
      boardMinutes: Math.floor(boardSeconds / 60),
      giftDiamondsReceived: flooredGiftDiamonds,
      // A 5-minute minimum session is proxied by at least 5 minutes on board.
      qualifiedSessions: boardSeconds >= MULTI_GUEST_MIN_SESSION_MINUTES * 60 ? 1 : 0,
    });
    if (!result.eligible || !result.tier) {
      throw new Error(`Conditions not met: ${result.missing.join(', ')}`);
    }

    claimDiamonds = result.claimDiamonds;
    const diamonds = Number(walletSnap.data().diamondBalance ?? 0);
    // Writes after all reads.
    tx.update(walletRef, {
      diamondBalance: diamonds + claimDiamonds,
      lastDepositEventId: claimId,
      updatedAt: serverTimestamp(),
    });
    tx.set(claimRef, {
      uid: user.uid,
      day,
      tierAmount: result.tier.deposit,
      claimDiamonds,
      boardSeconds,
      giftDiamonds: flooredGiftDiamonds,
      depositRecordId: record.recordId,
      createdAt: serverTimestamp(),
    });
    // Feed the agency-share ledger: the SP/Agent 10% is computed from this.
    const earnData = earnSnap.exists() ? earnSnap.data() : {};
    tx.set(earningsRef, {
      uid: user.uid,
      day,
      coinReward: Number(earnData.coinReward ?? 0),
      diamondReward: Number(earnData.diamondReward ?? 0) + claimDiamonds,
      updatedAt: serverTimestamp(),
    });
  });

  return { claimDiamonds };
}

/**
 * At the end of the 15-day pack, credits the matured 10% Diamond reward.
 * Idempotent: claimDepositReward uses the record flag + ledger receipt.
 */
export async function settleMultiGuestMaturity(
  user: UserProfile
): Promise<{ diamonds: number }> {
  const packSnap = await getDoc(doc(db, 'multiGuestRewards', user.uid));
  if (!packSnap.exists()) return { diamonds: 0 };
  const pack = packSnap.data();
  const termEnd = tsToMs(pack.termEndsAt);
  if (termEnd === 0 || Date.now() < termEnd) return { diamonds: 0 };
  const recordId = String(pack.depositRecordId ?? '');
  if (!recordId) return { diamonds: 0 };
  try {
    const diamonds = await claimDepositReward(user.uid, recordId);
    return { diamonds };
  } catch {
    return { diamonds: 0 };
  }
}

/** Estimated Diamonds at maturity for a deposit: principal + 10%. */
export { multiGuestMaturityDiamonds, multiGuestRemainingDays, multiGuestTier, multiGuestPackLocked };

export async function fetchAgencyRewardShareStatus(
  owner: UserProfile | null
): Promise<AgencyRewardShareStatus> {
  const role = agencyShareRole(owner);
  const empty: AgencyRewardShareStatus = {
    role,
    threshold: role ? agencyShareThreshold(role) : 0,
    qualifies: false,
    depositRecordId: '',
    windowStartMs: 0,
    windowEndMs: 0,
    daysRemaining: 0,
  };
  if (!owner || !role) return empty;

  try {
    const threshold = agencyShareThreshold(role);
    const deposits = await fetchAgencyShareDeposits(owner.uid);
    const accumulated = deposits.reduce((sum, record) => sum + record.amount, 0);
    const now = Date.now();
    const active =
      deposits.find(
        (record) => now >= record.createdAt && now < agencyShareWindowEnd(record)
      ) ?? null;
    if (!active || agencyTierLevel(role, accumulated) === 0) return empty;
    return {
      role,
      threshold,
      qualifies: true,
      depositRecordId: active.recordId,
      windowStartMs: active.createdAt,
      windowEndMs: agencyShareWindowEnd(active),
      daysRemaining: Math.max(
        0,
        Math.ceil((agencyShareWindowEnd(active) - now) / AGENCY_SHARE_DAY_MS)
      ),
    };
  } catch {
    return empty;
  }
}

export async function settleAgencyDailyRewardShares(
  owner: UserProfile | null
): Promise<AgencyRewardShareSettlement> {
  const role = agencyShareRole(owner);
  const empty: AgencyRewardShareSettlement = {
    settled: false,
    reason: 'not-agency',
    payoutCount: 0,
    paidCoins: 0,
    paidDiamonds: 0,
    memberCount: 0,
    windowStartMs: 0,
    windowEndMs: 0,
  };
  if (!owner || !role) return empty;

  // Shares are paid only while the agency's Commission Reward term is active:
  // taking the Commission Reward is what unlocks commission from members.
  const commissionSnap = await getDoc(doc(db, 'commissionRewards', owner.uid)).catch(
    () => null
  );
  const commissionEndMs =
    commissionSnap && commissionSnap.exists() ? tsToMs(commissionSnap.data().termEndsAt) : 0;
  if (!commissionEndMs || Date.now() >= commissionEndMs) {
    return { ...empty, reason: 'no-active-commission' };
  }

  let deposits: DepositRecord[];
  try {
    deposits = await fetchAgencyShareDeposits(owner.uid);
  } catch {
    return { ...empty, reason: 'deposit-read-failed' };
  }
  // Tiers count the ACCUMULATED deposit (all active records), not one record.
  const accumulatedDeposit = deposits.reduce((sum, record) => sum + record.amount, 0);
  if (agencyTierLevel(role, accumulatedDeposit) === 0) {
    return { ...empty, reason: 'no-qualifying-deposit' };
  }
  if (!deposits.length) return { ...empty, reason: 'no-qualifying-deposit' };

  let members: AgencyShareMember[];
  try {
    members = await resolveAgencyShareMembers(owner, role);
  } catch {
    return { ...empty, reason: 'member-read-failed' };
  }
  if (!members.length) return { ...empty, reason: 'no-members' };

  let paidCoins = 0;
  let paidDiamonds = 0;
  let payoutCount = 0;
  let windowStartMs = 0;
  let windowEndMs = 0;
  const walletRef = doc(db, 'wallets', owner.uid);

  for (const day of completedShareDays()) {
    const dayStartMs = localDayStartMs(day);
    if (!dayStartMs) continue;
    const dayEndMs = dayStartMs + AGENCY_SHARE_DAY_MS;
    const deposit = deposits.find((record) => {
      const recordEnd = agencyShareWindowEnd(record);
      return (
        dayStartMs >= record.createdAt &&
        dayEndMs <= recordEnd &&
        record.amount >= agencyShareThreshold(role)
      );
    });
    if (!deposit) continue;
    windowStartMs = deposit.createdAt;
    windowEndMs = agencyShareWindowEnd(deposit);

    for (const member of members) {
      const shareId = `${REWARD_SHARE_PREFIX}${owner.uid}_${member.uid}_${day}`;
      const shareRef = doc(db, 'rewardShares', shareId);
      const earningsRef = doc(db, 'dailyRewardEarnings', `${member.uid}_${day}`);
      const coinLedgerRef = doc(db, 'wallets', owner.uid, 'transactions', `${shareId}_c`);
      const diamondLedgerRef = doc(db, 'wallets', owner.uid, 'transactions', `${shareId}_d`);

      let baseCoin = 0;
      let baseDiamond = 0;
      try {
        const [earnSnap, shareSnap] = await Promise.all([
          getDoc(earningsRef),
          getDoc(shareRef),
        ]);
        if (shareSnap.exists() || !earnSnap.exists()) continue;
        baseCoin = Number(earnSnap.data().coinReward ?? 0);
        baseDiamond = Number(earnSnap.data().diamondReward ?? 0);
      } catch {
        continue;
      }
      if (baseCoin + baseDiamond <= 0) continue;

      const percent = agencySharePercent(role, member.role, accumulatedDeposit);
      if (percent <= 0) continue;
      // Only Diamonds are shared: 5% for an SP's Agent member, 10% for Hosts.
      const shareCoin = 0;
      const shareDiamond = Math.floor((baseDiamond * percent) / 100);
      if (shareDiamond <= 0) continue;

      try {
        let wrote = false;
        await runTransaction(db, async (tx) => {
          const [freshShare, walletSnap] = await Promise.all([
            tx.get(shareRef),
            tx.get(walletRef),
          ]);
          if (freshShare.exists()) return;
          if (!walletSnap.exists()) throw new Error('Wallet not initialized.');

          const coins = Number(walletSnap.data().coinBalance ?? 0);
          const diamonds = Number(walletSnap.data().diamondBalance ?? 0);

          tx.set(shareRef, {
            shareId,
            recipientUid: owner.uid,
            recipientRole: role,
            sourceUid: member.uid,
            sourceRole: member.role,
            sourceUsername: clampStr(member.username || member.uid.slice(0, 8), 32),
            sourceDisplayName: clampStr(member.displayName || member.username || 'Member', 64),
            day,
            baseCoin,
            baseDiamond,
            shareCoin,
            shareDiamond,
            percent,
            depositRecordId: deposit.recordId,
            windowStartMillis: deposit.createdAt,
            windowEndMillis: windowEndMs,
            createdAt: serverTimestamp(),
          });
          tx.update(walletRef, {
            coinBalance: coins + shareCoin,
            diamondBalance: diamonds + shareDiamond,
            lastRewardShareId: shareId,
            updatedAt: serverTimestamp(),
          });
          if (shareCoin > 0) {
            tx.set(coinLedgerRef, {
              transactionId: `${shareId}_c`,
              uid: owner.uid,
              currency: 'COIN',
              direction: 'CREDIT',
              amount: shareCoin,
              reason: clampStr(
                `Agency reward share (${percent}%): ${member.role} @${member.username} ${day}`,
                160
              ),
              counterparty: clampStr(`@${member.username}`, 64),
              idempotencyKey: shareId,
              createdAt: serverTimestamp(),
            });
          }
          if (shareDiamond > 0) {
            tx.set(diamondLedgerRef, {
              transactionId: `${shareId}_d`,
              uid: owner.uid,
              currency: 'DIAMOND',
              direction: 'CREDIT',
              amount: shareDiamond,
              reason: clampStr(
                `Agency reward share (${percent}%): ${member.role} @${member.username} ${day}`,
                160
              ),
              counterparty: clampStr(`@${member.username}`, 64),
              idempotencyKey: shareId,
              createdAt: serverTimestamp(),
            });
          }
          wrote = true;
        });
        if (wrote) {
          paidCoins += shareCoin;
          paidDiamonds += shareDiamond;
          payoutCount += 1;
        }
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('Wallet not')) {
          return {
            settled: payoutCount > 0,
            reason: 'wallet-missing',
            payoutCount,
            paidCoins,
            paidDiamonds,
            memberCount: members.length,
            windowStartMs,
            windowEndMs,
          };
        }
        // Any other failure only skips this share; the remaining shares retry
        // on the next settlement run.
      }
    }
  }

  return {
    settled: payoutCount > 0,
    reason: payoutCount > 0 ? 'settled' : 'nothing-to-settle',
    payoutCount,
    paidCoins,
    paidDiamonds,
    memberCount: members.length,
    windowStartMs,
    windowEndMs,
  };
}

export function subscribeAgencyRewardSharePayouts(
  uid: string,
  onData: (payouts: AgencyRewardSharePayout[]) => void
): Unsubscribe {
  return listenWithRetry(
    query(
      collection(db, 'rewardShares'),
      where('recipientUid', '==', uid),
      limit(200)
    ),
    (snap) => {
      const list: AgencyRewardSharePayout[] = snap.docs.map((shareSnap) => {
        const d = shareSnap.data();
        return {
          shareId: shareSnap.id,
          recipientUid: String(d.recipientUid ?? ''),
          recipientRole: (d.recipientRole as AgencyShareRole) ?? 'AGENT',
          sourceUid: String(d.sourceUid ?? ''),
          sourceRole: (d.sourceRole as AgencyShareSourceRole) ?? 'HOST',
          sourceUsername: String(d.sourceUsername ?? ''),
          sourceDisplayName: String(d.sourceDisplayName ?? ''),
          day: String(d.day ?? ''),
          baseCoin: Number(d.baseCoin ?? 0),
          baseDiamond: Number(d.baseDiamond ?? 0),
          shareCoin: Number(d.shareCoin ?? 0),
          shareDiamond: Number(d.shareDiamond ?? 0),
          depositRecordId: String(d.depositRecordId ?? ''),
          windowStartMs: Number(d.windowStartMillis ?? 0),
          windowEndMs: Number(d.windowEndMillis ?? 0),
          timestampLabel: formatTimestamp(d.createdAt),
          createdAtMs: tsToMs(d.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list.slice(0, 60));
    },
    () => onData([])
  );
}






