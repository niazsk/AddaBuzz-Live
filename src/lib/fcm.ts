import { getMessaging, getToken, onMessage, deleteToken, isSupported } from 'firebase/messaging';
import { app } from './firebase';
import { doc, setDoc, deleteDoc, getDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { db } from './firebase';

const VAPID_KEY = 'BHsVnOGY_JUo3WU1DqYkOMVspi-1VZGV7N_Vs_6vS22Q5a92vJ3X5WJgKq5t';

let messagingInstance: ReturnType<typeof getMessaging> | null = null;

export async function getMessagingInstance() {
  if (messagingInstance) return messagingInstance;
  const supported = await isSupported();
  if (!supported) return null;
  messagingInstance = getMessaging(app);
  return messagingInstance;
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  } catch {
    return false;
  }
}

export async function getFCMToken(): Promise<string | null> {
  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return null;
    const token = await getToken(messaging, { vapidKey: VAPID_KEY });
    return token;
  } catch {
    return null;
  }
}

export async function deleteFCMToken(): Promise<void> {
  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return;
    await deleteToken(messaging);
  } catch {
    // ignore
  }
}

export async function storeFCMToken(uid: string, token: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    const existingTokens = snap.exists() ? (snap.data().fcmTokens as string[] | undefined) ?? [] : [];
    if (!existingTokens.includes(token)) {
      await setDoc(userRef, { fcmTokens: arrayUnion(token), updatedAt: serverTimestamp() }, { merge: true });
    }
  } catch {
    // non-critical
  }
}

export async function removeFCMToken(uid: string, token: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const existingTokens = (snap.data().fcmTokens as string[] | undefined) ?? [];
    const filtered = existingTokens.filter((t) => t !== token);
    if (filtered.length !== existingTokens.length) {
      await setDoc(userRef, { fcmTokens: filtered, updatedAt: serverTimestamp() });
    }
  } catch {
    // non-critical
  }
}

export async function initFCMForUser(uid: string): Promise<string | null> {
  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;
  const token = await getFCMToken();
  if (token) {
    await storeFCMToken(uid, token);
  }
  return token;
}

export function onForegroundMessage(
  handler: (payload: {
    notification?: { title?: string; body?: string; icon?: string };
    data?: Record<string, string>;
  }) => void
): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;

  void getMessagingInstance().then((messaging) => {
    if (!messaging || cancelled) return;
    unsubscribe = onMessage(messaging, handler);
  });

  return () => {
    cancelled = true;
    unsubscribe?.();
    unsubscribe = null;
  };
}

export async function refreshFCMToken(uid: string): Promise<void> {
  await deleteFCMToken();
  await initFCMForUser(uid);
}