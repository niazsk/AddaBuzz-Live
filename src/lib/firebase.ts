import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  doc,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions } from 'firebase/functions';
import firebaseConfig from '../../firebase-applet-config.json';
import { classifySyncError } from './sync';

export const app = initializeApp(firebaseConfig);

// Persisted cache keeps the last-known rooms/profile/wallet on screen across
// refreshes and server quota pauses instead of dropping to empty/sign-in UI.
export const db = initializeFirestore(
  app,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);

// One-time purge of poisoned local mutation queues. Writes queued before a
// rules fix (e.g., game wins that pre-date the wallet-credit rule) can never
// succeed: their absolute balances and preconditions are stale, so the SDK
// retries them forever and spams permission errors. Bump CACHE_PURGE_VERSION
// to force a fresh local cache. Pending writes + cached docs are dropped;
// server data is untouched and re-syncs immediately.
const CACHE_PURGE_VERSION = '2026-12-04-game-wins';
const needsPurge =
  typeof window !== 'undefined' &&
  (() => {
    try {
      if (localStorage.getItem('fbCachePurge') === CACHE_PURGE_VERSION) return false;
      localStorage.setItem('fbCachePurge', CACHE_PURGE_VERSION);
      return true;
    } catch {
      return false;
    }
  })();
if (needsPurge) {
  // Runs synchronously at module init, before any listener can attach, so the
  // SDK's FIFO async queue processes the clear before app subscriptions start.
  void clearIndexedDbPersistence(db).catch(() => undefined);
}

/**
 * Resolves once the one-time persistence purge (if any) has finished.
 * Firestore-dependent startup code should await this so the clear always
 * completes before listeners attach — otherwise a still-open older tab (or a
 * race at startup) keeps the poisoned mutation queue alive.
 */
export const firestoreReady: Promise<void> = needsPurge
  ? clearIndexedDbPersistence(db).catch(() => undefined)
  : Promise.resolve();
export const auth = getAuth(app);
export const storage = getStorage(app);
// Lucky gifts are rolled by the `openLuckyGift` callable so a modified client
// can never forge a jackpot.
export const functions = getFunctions(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const raw = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: raw.replace(/^Firebase(Error)?:\s*/i, ''),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  const kind = classifySyncError(error);
  const friendly =
    kind === 'quota'
      ? 'Server daily limit reached. Sync retries automatically.'
      : kind === 'network'
        ? 'Connection problem. Retrying automatically.'
        : errInfo.error;
  throw new Error(friendly);
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

testConnection();

export { firebaseConfig };
