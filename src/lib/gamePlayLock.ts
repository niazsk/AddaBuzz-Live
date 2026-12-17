import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import {
  GameWinLimitStatus,
  gameWinLimitStatus,
  isGameWinKey,
} from './gameWinLimit';

/**
 * Reads the user's recent game-win ledger entries and returns the 24h limit
 * state. Only the owner's own wallet subcollection is read, which the rules
 * already allow.
 */
export async function fetchGameWinLimitStatus(uid: string): Promise<GameWinLimitStatus> {
  const snap = await getDocs(
    query(
      collection(db, 'wallets', uid, 'transactions'),
      orderBy('createdAt', 'desc'),
      limit(300)
    )
  );
  const entries: { amount: number; createdAtMs: number }[] = [];
  for (const docSnap of snap.docs) {
    const d = docSnap.data();
    if (d.currency !== 'COIN' || d.direction !== 'CREDIT') continue;
    if (!isGameWinKey(String(d.idempotencyKey ?? ''))) continue;
    const ms = d.createdAt && typeof d.createdAt.toMillis === 'function' ? d.createdAt.toMillis() : 0;
    entries.push({ amount: Number(d.amount ?? 0), createdAtMs: ms });
  }
  return gameWinLimitStatus(entries, Date.now());
}

/** Throws when the ID has won 50L in the last 24 hours. */
export async function assertGamePlayAllowed(uid: string): Promise<void> {
  const status = await fetchGameWinLimitStatus(uid);
  if (status.locked) {
    const hours = Math.max(1, Math.ceil((status.unlocksAtMs - Date.now()) / 3600000));
    throw new Error(
      `Game play locked: the 50L win limit was reached in the last 24 hours. Try again in about ${hours} hour(s).`
    );
  }
}
