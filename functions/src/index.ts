import { randomBytes } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { initializeApp } from 'firebase-admin/app';
import type { DocumentReference } from 'firebase-admin/firestore';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { luckyBoxFor, luckyTier, resolveMultiplierTable, rollLucky } from './lucky';
import { detectProfanity } from './moderation';

const app = initializeApp();
// The app uses a named Firestore database, not (default).
const DATABASE_ID = 'ai-studio-addabuzzlive-ecc1d7d4-659c-4060-9ada-c9001252a23f';
const db = getFirestore(app, DATABASE_ID);

const REGION = 'us-central1';
const MIN_INTERVAL_MS = 300;
const MAX_OPENS_PER_MINUTE = 60;
const ADMIN_EMAILS = ['niazskapp@gmail.com', 'fayselsk@gmail.com'];

function randomId(): string {
  return randomBytes(6).toString('hex');
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function clampText(value: unknown, max: number): string {
  const text = typeof value === 'string' ? value : '';
  return text.slice(0, max);
}

interface OpenLuckyData {
  roomId?: unknown;
  boxId?: unknown;
  recipientUid?: unknown;
  requestId?: unknown;
}

/**
 * Authoritative Lucky gift open.
 *
 * The client sends only which box and who receives it. The price comes from
 * the server catalog and the outcome is rolled here, then written with the
 * Admin SDK in a single transaction (wallets + ledger + receipt + room
 * message). Firestore rules no longer accept client-created lucky receipts,
 * so a modified client cannot claim a jackpot.
 */
export const openLuckyGift = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Sign in to open a Lucky gift.');
  }

  const data = (request.data ?? {}) as OpenLuckyData;
  const roomId = asString(data.roomId).trim();
  const boxId = asString(data.boxId).trim();
  const recipientUid = asString(data.recipientUid).trim();
  const requestId = asString(data.requestId).trim();

  if (!/^[A-Za-z0-9_-]{3,128}$/.test(roomId)) {
    throw new HttpsError('invalid-argument', 'Invalid room.');
  }
  if (!/^[A-Za-z0-9_-]{3,128}$/.test(recipientUid)) {
    throw new HttpsError('invalid-argument', 'Invalid recipient.');
  }
  if (requestId && !/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) {
    throw new HttpsError('invalid-argument', 'Invalid request id.');
  }
  if (recipientUid === uid) {
    throw new HttpsError('failed-precondition', 'You cannot open a Lucky gift for yourself.');
  }

  const box = luckyBoxFor(boxId);
  if (!box) {
    throw new HttpsError('invalid-argument', 'Unknown Lucky box.');
  }

  const eventId = `gift_${requestId || `${Date.now()}_${randomId()}`}`;
  const nowMs = Date.now();
  const minuteKey = Math.floor(nowMs / 60_000);

  const senderWalletRef = db.doc(`wallets/${uid}`);
  const senderUserRef = db.doc(`users/${uid}`);
  const recipientWalletRef = db.doc(`wallets/${recipientUid}`);
  const recipientUserRef = db.doc(`users/${recipientUid}`);
  const roomRef = db.doc(`liveRooms/${roomId}`);
  const eventRef = db.doc(`giftEvents/${eventId}`);
  const rateRef = db.doc(`luckyRateLimits/${uid}`);
  // Tunable weights: create luckyConfig/multiplierTable with { entries: [{ mult, weight }] }
  // to override DEFAULT_MULTIPLIER_TABLE without a code deploy.
  const configRef = db.doc('luckyConfig/multiplierTable');

  try {
    return await db.runTransaction(async (tx) => {
      // ---- Reads (must all happen before the first write) ----
      const [
        senderWalletSnap,
        senderUserSnap,
        recipientWalletSnap,
        recipientUserSnap,
        roomSnap,
        eventSnap,
        rateSnap,
        configSnap,
      ] = await Promise.all([
        tx.get(senderWalletRef),
        tx.get(senderUserRef),
        tx.get(recipientWalletRef),
        tx.get(recipientUserRef),
        tx.get(roomRef),
        tx.get(eventRef),
        tx.get(rateRef),
        tx.get(configRef),
      ]);
      const multiplierTable = resolveMultiplierTable(configSnap.data());

      if (!senderWalletSnap.exists) {
        throw new HttpsError('failed-precondition', 'Wallet not initialized.');
      }
      if (!recipientWalletSnap.exists) {
        throw new HttpsError('failed-precondition', 'Recipient wallet is not initialized.');
      }

      const senderWallet = senderWalletSnap.data() ?? {};
      const coins = Number(senderWallet.coinBalance ?? 0);

      // Idempotent retry: the same request id returns the original outcome.
      if (eventSnap.exists) {
        const existing = eventSnap.data() ?? {};
        if (existing.senderUid !== uid || existing.recipientUid !== recipientUid) {
          throw new HttpsError('failed-precondition', 'This request id is already in use.');
        }
        const multiplier = Number(existing.multiplierApplied ?? Number(existing.luckyMultiplier ?? 10) / 10);
        const senderReturnCoins = Number(
          existing.senderReturnCoins ?? existing.luckyValue ?? 0
        );
        const recipientDiamonds = Number(existing.recipientDiamondsAwarded ?? existing.recipientDiamonds ?? 0);
        return {
          value: senderReturnCoins,
          multiplier,
          senderReturnCoins,
          netSenderCoinDelta: Number(existing.netSenderCoinDelta ?? -box.price + senderReturnCoins),
          diamonds: recipientDiamonds,
          recipientDiamondsAwarded: recipientDiamonds,
          tier: luckyTier(multiplier),
          isBonus: Boolean(existing.isBonus ?? senderReturnCoins > box.price),
          status: 'COMPLETED',
          coinBalance: coins,
        };
      }

      // Rate limit per account so a script cannot hammer the function.
      const rate = rateSnap.data() ?? {};
      const lastAt = rate.lastAt instanceof Timestamp ? rate.lastAt.toMillis() : 0;
      if (nowMs - lastAt < MIN_INTERVAL_MS) {
        throw new HttpsError('resource-exhausted', 'Slow down a little and try again.');
      }
      const minuteCount = rate.minuteKey === minuteKey ? Number(rate.minuteCount ?? 0) : 0;
      if (minuteCount >= MAX_OPENS_PER_MINUTE) {
        throw new HttpsError('resource-exhausted', 'Too many Lucky opens. Try again in a minute.');
      }

      const room = roomSnap.data();
      if (!room) {
        throw new HttpsError('not-found', 'This live room no longer exists.');
      }
      if (room.status && room.status !== 'LIVE') {
        throw new HttpsError('failed-precondition', 'This live room has ended.');
      }

      const senderUser = senderUserSnap.data() ?? {};
      const senderEmail = String(senderUser.email ?? request.auth?.token.email ?? '');
      const isAdminSender = ADMIN_EMAILS.includes(senderEmail);
      const giftsAllowed =
        room.allowGifts !== false || room.hostUid === uid || isAdminSender;
      if (!giftsAllowed) {
        throw new HttpsError('failed-precondition', 'Gifts are turned off in this room.');
      }

      const seatList = Array.isArray(room.seats) ? room.seats : [];
      const recipientSeat = seatList.find(
        (seat) => seat && seat.status === 'OCCUPIED' && seat.occupantUid === recipientUid
      );
      const isHostRecipient = room.hostUid === recipientUid;
      const hostGiftingViewer =
        room.hostUid === uid && room.mode === 'VIDEO' && recipientUserSnap.exists;
      if (!isHostRecipient && !recipientSeat && !hostGiftingViewer) {
        throw new HttpsError('failed-precondition', 'That guest is no longer on stage.');
      }

      if (coins < box.price) {
        throw new HttpsError(
          'failed-precondition',
          `Insufficient Coins (need ${box.price.toLocaleString()}).`
        );
      }

      const recipientUser = recipientUserSnap.data() ?? {};
      const recipientUsername = clampText(
        recipientUser.username ?? recipientSeat?.occupantUsername ?? 'user',
        32
      );
      const recipientDisplayName = clampText(
        recipientUser.displayName ??
          recipientSeat?.occupantName ??
          recipientUsername,
        64
      );
      const senderUsername = clampText(
        senderUser.username ?? request.auth?.token.name ?? 'user',
        32
      );
      const senderDisplayName = clampText(
        senderUser.displayName ?? request.auth?.token.name ?? senderUsername,
        64
      );
      const senderAccountType =
        senderUser.accountType === 'AGENT' || senderUser.accountType === 'SP'
          ? senderUser.accountType
          : 'USER';

      // Agency commission is resolved from the recipient's profile.
      let commissionUid: string | undefined;
      let commissionAmount = 0;
      let commissionRate = 0;
      let commissionWalletRef: DocumentReference | null = null;
      let commissionBalance = 0;

      const agencyUid = recipientUser.superAgentUid || recipientUser.hostAgencyUid;
      if (
        typeof agencyUid === 'string' &&
        agencyUid &&
        agencyUid !== recipientUid &&
        agencyUid !== uid
      ) {
        const ratePct = recipientUser.accountType === 'AGENT' ? 5 : 10;
        const amount = Math.max(1, Math.floor((box.price * ratePct) / 100));
        const agencyWalletRef = db.doc(`wallets/${agencyUid}`);
        const agencyWalletSnap = await tx.get(agencyWalletRef);
        if (agencyWalletSnap.exists) {
          commissionUid = agencyUid;
          commissionAmount = amount;
          commissionRate = ratePct;
          commissionWalletRef = agencyWalletRef;
          commissionBalance = Number(agencyWalletSnap.data()?.diamondBalance ?? 0);
        }
      }

      // ---- Roll + writes ----
      const roll = rollLucky(box.price, multiplierTable);
      // senderReturnCoins: coins returned to sender (gift_price × multiplier, rounded)
      const senderReturnCoins = roll.senderReturnCoins;
      // netSenderCoinDelta: -giftPrice + senderReturnCoins (may be negative = loss, positive = profit)
      const netSenderCoinDelta = roll.netSenderCoinDelta;
      // Recipient diamonds are ALWAYS 2% of gift_price (deterministic, NOT based on multiplier)
      const recipientDiamonds = roll.recipientDiamonds;
      const giftName = `${box.name} \u00d7${roll.multiplier}`;
      const senderTxId = `tx_${nowMs}_${randomId()}`;
      const winTxId = `tx_w_${nowMs}_${randomId()}`;
      const recipientTxId = `tx_r_${nowMs}_${randomId()}`;

      // Net sender coin change: -gift_price + senderReturnCoins
      const senderCoinBalance = coins + netSenderCoinDelta;

      tx.update(senderWalletRef, {
        coinBalance: senderCoinBalance,
        lastGiftEventId: eventId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.doc(`wallets/${uid}/transactions/${senderTxId}`), {
        transactionId: senderTxId,
        uid,
        currency: 'COIN',
        direction: 'DEBIT',
        amount: box.price,
        reason: clampText(`Opened ${giftName} for @${recipientUsername}`, 160),
        counterparty: clampText(`@${recipientUsername}`, 64),
        idempotencyKey: eventId,
        createdAt: FieldValue.serverTimestamp(),
        // Ledger entries
        netSenderCoinDelta,
        senderReturnCoins,
      });
      tx.set(db.doc(`wallets/${uid}/transactions/${winTxId}`), {
        transactionId: winTxId,
        uid,
        currency: 'COIN',
        direction: 'CREDIT',
        amount: senderReturnCoins,
        reason: clampText(`Lucky return: ${giftName} (${roll.tier})`, 160),
        idempotencyKey: eventId,
        createdAt: FieldValue.serverTimestamp(),
      });

      const recipientCurrentDiamonds = Number(recipientWalletSnap.data()?.diamondBalance ?? 0);
      tx.update(recipientWalletRef, {
        diamondBalance: recipientCurrentDiamonds + recipientDiamonds,
        lastGiftEventId: eventId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.doc(`wallets/${recipientUid}/transactions/${recipientTxId}`), {
        transactionId: recipientTxId,
        uid: recipientUid,
        currency: 'DIAMOND',
        direction: 'CREDIT',
        amount: recipientDiamonds,
        reason: clampText(`Received 2% Diamond reward from ${giftName}`, 160),
        counterparty: clampText(`@${senderUsername}`, 64),
        idempotencyKey: eventId,
        createdAt: FieldValue.serverTimestamp(),
        // Ledger: recipient_diamonds_awarded
        recipientDiamondsAwarded: recipientDiamonds,
      });

      if (commissionUid && commissionAmount > 0 && commissionWalletRef) {
        tx.update(commissionWalletRef, {
          diamondBalance: commissionBalance + commissionAmount,
          lastGiftEventId: eventId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        const commissionTxId = `tx_c_${nowMs}_${randomId()}`;
        tx.set(db.doc(`wallets/${commissionUid}/transactions/${commissionTxId}`), {
          transactionId: commissionTxId,
          uid: commissionUid,
          currency: 'DIAMOND',
          direction: 'CREDIT',
          amount: commissionAmount,
          reason: clampText(
            `Agency Commission (${commissionRate}%): @${recipientUsername} opened ${giftName}`,
            160
          ),
          counterparty: clampText(`@${recipientUsername}`, 64),
          idempotencyKey: eventId,
          createdAt: FieldValue.serverTimestamp(),
        });

        const d = new Date(nowMs);
        const dateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
          2,
          '0'
        )}-${String(d.getUTCDate()).padStart(2, '0')}`;
        const storyRef = db.collection('agencyCommissions').doc();
        tx.set(storyRef, {
          id: storyRef.id,
          eventId,
          superAgentUid: commissionUid,
          memberUid: recipientUid,
          memberUsername: clampText(recipientUsername, 32),
          memberDisplayName: clampText(recipientDisplayName, 64),
          memberType: recipientUser.accountType === 'AGENT' ? 'AGENT' : 'HOST',
          giftName: clampText(giftName, 48),
          giftPrice: box.price,
          commissionRate: commissionRate / 100,
          commissionAmount,
          dateKey,
          createdAt: FieldValue.serverTimestamp(),
          timestampMillis: nowMs,
        });
      }

      // Immutable receipt — the security anchor for every wallet credit.
      tx.set(eventRef, {
        eventId,
        contextType: 'ROOM',
        contextId: roomId,
        senderUid: uid,
        senderUsername,
        recipientUid,
        recipientUsername,
        recipientDisplayName,
        giftId: box.giftId,
        giftName: clampText(giftName, 48),
        giftCurrency: 'COIN',
        giftAmount: box.price,
        status: 'COMPLETED',
        // Spec fields — all derived from the server-side roll only.
        multiplierApplied: roll.multiplier,
        senderReturnCoins,
        netSenderCoinDelta,
        recipientDiamondsAwarded: recipientDiamonds,
        isBonus: roll.isBonus,
        // Legacy field names kept readable for older clients/dashboards.
        recipientDiamonds,
        luckyValue: senderReturnCoins,
        luckyMultiplier: Math.round(roll.multiplier * 10),
        ...(commissionUid
          ? { commissionUid, commissionAmount, commissionRate }
          : {}),
        createdAt: FieldValue.serverTimestamp(),
      });

      const msgId = `msg_gift_${nowMs}_${randomId()}`;
      tx.set(db.doc(`liveRooms/${roomId}/messages/${msgId}`), {
        id: msgId,
        roomId,
        uid,
        username: senderUsername,
        displayName: senderDisplayName,
        accountType: senderAccountType,
        text: clampText(
          `Opened ${giftName} \u00b7 ${roll.tier} multiplier\n          Net sender coins: ${netSenderCoinDelta > 0 ? `+${netSenderCoinDelta.toLocaleString()}` : netSenderCoinDelta.toLocaleString()} ${netSenderCoinDelta === 0 ? '(break-even)' : ''}\n          Recipient diamonds: ${recipientDiamonds.toLocaleString()} (2% of ${box.price.toLocaleString()} gift price)`,
          400
        ),
        isGiftEvent: true,
        giftId: box.giftId,
        giftName: clampText(giftName, 48),
        giftCurrency: 'COIN',
        giftAmount: box.price,
        giftRecipientUid: recipientUid,
        giftRecipientName: clampText(recipientDisplayName, 64),
        giftRecipientDiamonds: recipientDiamonds,
        // Real-time gift animation broadcast metadata.
        luckyMultiplier: roll.multiplier,
        luckyIsBonus: roll.isBonus,
        senderReturnCoins,
        netSenderCoinDelta,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        rateRef,
        {
          lastAt: Timestamp.fromMillis(nowMs),
          minuteKey,
          minuteCount: minuteCount + 1,
        },
        { merge: true }
      );

      return {
        value: senderReturnCoins,
        multiplier: roll.multiplier,
        senderReturnCoins,
        netSenderCoinDelta,
        diamonds: recipientDiamonds,
        recipientDiamondsAwarded: recipientDiamonds,
        tier: roll.tier,
        isBonus: roll.isBonus,
        status: 'COMPLETED',
        coinBalance: senderCoinBalance,
      };
    });
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error('openLuckyGift failed', error);
    throw new HttpsError('internal', 'Could not open the Lucky gift. Please try again.');
  }
});

// ---------------------------------------------------------------------------
// Hidden moderation rule: any abusive text in a room comment or message is
// removed and the sender is auto-suspended by the backend (not the client).
// ---------------------------------------------------------------------------

async function moderateText(
  uid: string,
  text: string,
  context: string,
  ref: DocumentReference
): Promise<void> {
  if (!uid || !text) return;
  const result = detectProfanity(text);
  if (!result.flagged) return;

  await ref.delete().catch(() => undefined);
  await db.doc(`users/${uid}`).set(
    {
      isSuspended: true,
      suspendedReason: 'Automatic: abusive language',
      suspendedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  await db.collection('moderationLogs').add({
    uid,
    text: text.slice(0, 300),
    context,
    matches: result.matches,
    action: 'AUTO_SUSPEND',
    createdAt: FieldValue.serverTimestamp(),
  });
}

const textOf = (data: Record<string, unknown>): string =>
  String(data.text ?? data.message ?? data.content ?? '');
const senderOf = (data: Record<string, unknown>): string =>
  String(data.uid ?? data.senderUid ?? data.authorUid ?? data.occupantUid ?? '');

export const moderateRoomComment = onDocumentCreated(
  { document: 'liveRooms/{roomId}/comments/{commentId}', database: DATABASE_ID, region: REGION },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data() as Record<string, unknown>;
    await moderateText(senderOf(data), textOf(data), event.document, snap.ref);
  }
);

export const moderateDirectMessage = onDocumentCreated(
  { document: 'messages/{messageId}', database: DATABASE_ID, region: REGION },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data() as Record<string, unknown>;
    await moderateText(senderOf(data), textOf(data), event.document, snap.ref);
  }
);


