import { auth } from '../lib/firebase';
import { liveApiUrl } from '../lib/apiBase';
import { assertCleanText } from '../lib/profanity';
import type {
  Conversation,
  DirectMessage,
  MessageKind,
} from '../types/app';

// ─────────────────────────────────────────────────────────────
// DM transport: Express proxy → Supabase (service role)
//
// This Supabase project signs tokens with asymmetric ES256 keys, so a
// self-minted HS256 JWT is rejected by GoTrue. The API verifies the
// Firebase ID token and performs all DM reads/writes server-side; this
// module only talks to /api/dm/* and listens to its SSE event stream.
// ─────────────────────────────────────────────────────────────

// Row shapes (match supabase/migrations/20261204000000_init_dm.sql)
interface ConversationRow {
  id: string;
  user_one_id: string;
  user_two_id: string;
  last_message_text: string | null;
  last_message_at: string | null;
  last_sender_id: string | null;
  unread_count_one: number;
  unread_count_two: number;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  message_type: string;
  media_url: string | null;
  // Gift announcements (message_type = 'gift'). These columns are optional and
  // only exist after the `dm_gift_messages` migration has been applied.
  gift_id?: string | null;
  gift_name?: string | null;
  gift_currency?: string | null;
  gift_amount?: number | null;
  gift_recipient_uid?: string | null;
  gift_recipient_name?: string | null;
  gift_recipient_diamonds?: number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

type StreamEvent =
  | { type: 'message'; row: MessageRow }
  | { type: 'conversation'; row: ConversationRow }
  | { type: 'message_deleted'; id: string }
  | { type: 'typing'; conversationId: string; uid: string };

// ─────────────────────────────────────────────────────────────
// Transport helpers
// ─────────────────────────────────────────────────────────────

async function dmFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Sign in required.');
  const res = await fetch(liveApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `DM request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

type StreamState = {
  listeners: Set<(event: StreamEvent) => void>;
  controller: AbortController;
};
const streams = new Map<string, StreamState>();

const sleepMs = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function getStream(): StreamState {
  let state = streams.get('dm');
  if (state) return state;

  const created: StreamState = {
    listeners: new Set(),
    controller: new AbortController(),
  };
  streams.set('dm', created);

  // Reconnect loop: Android WebView drops the SSE connection when the app is
  // backgrounded or the network changes. Without this the dead stream stayed
  // cached and messages never appeared in realtime until a full reload.
  const connect = async () => {
    while (!created.controller.signal.aborted) {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) {
          await sleepMs(2000);
          continue;
        }
        const res = await fetch(liveApiUrl('/api/dm/events'), {
          headers: { Authorization: `Bearer ${idToken}` },
          signal: created.controller.signal,
        });
        if (!res.ok || !res.body) {
          await sleepMs(2500);
          continue;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!created.controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() ?? '';
          for (const chunk of chunks) {
            const line = chunk.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            try {
              const event = JSON.parse(line.slice(5).trim()) as StreamEvent;
              for (const listener of created.listeners) listener(event);
            } catch {
              /* ignore malformed / heartbeat frames */
            }
          }
        }
      } catch {
        if (created.controller.signal.aborted) break;
      }
      if (!created.controller.signal.aborted) await sleepMs(2500);
    }
  };
  void connect();

  return created;
}

function releaseStream(state: StreamState): void {
  if (state.listeners.size === 0) {
    state.controller.abort();
    streams.delete('dm');
  }
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

/** Canonical pair ordering — satisfies CHECK (user_one_id < user_two_id). */
export function normalizeUserPair(uid1: string, uid2: string): [string, string] {
  return uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
}

function otherUid(row: ConversationRow, uid: string): string {
  return row.user_one_id === uid ? row.user_two_id : row.user_one_id;
}

function kindFromType(t: string): MessageKind {
  const up = t.toUpperCase();
  if (up === 'IMAGE' || up === 'VOICE' || up === 'FILE' || up === 'GIFT') {
    return up as MessageKind;
  }
  return 'TEXT';
}

function rowToAppMessage(row: MessageRow): DirectMessage {
  const giftEvent = row.message_type === 'gift' || Boolean(row.gift_id);
  const giftCurrency =
    row.gift_currency === 'DIAMOND' || row.gift_currency === 'COIN'
      ? row.gift_currency
      : undefined;
  return {
    id: row.id,
    senderUid: row.sender_id,
    text: row.content,
    timestampLabel: new Date(row.created_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAtMs: new Date(row.created_at).getTime(),
    kind: kindFromType(row.message_type),
    mediaUrl: row.media_url ?? undefined,
    ...(giftEvent
      ? {
          isGiftEvent: true,
          giftId: row.gift_id ?? undefined,
          giftName: row.gift_name ?? undefined,
          giftCurrency,
          giftAmount:
            typeof row.gift_amount === 'number' ? row.gift_amount : undefined,
          giftRecipientUid: row.gift_recipient_uid ?? undefined,
          giftRecipientName: row.gift_recipient_name ?? undefined,
          giftRecipientDiamonds:
            typeof row.gift_recipient_diamonds === 'number'
              ? row.gift_recipient_diamonds
              : undefined,
        }
      : {}),
  };
}

function rowToAppConversation(
  row: ConversationRow,
  uid: string
): Conversation {
  return {
    conversationId: row.id,
    participantUid: otherUid(row, uid),
    unreadCount:
      row.user_one_id === uid ? row.unread_count_one : row.unread_count_two,
    lastSenderUid: row.last_sender_id ?? undefined,
    lastMessageAtMs: row.last_message_at
      ? new Date(row.last_message_at).getTime()
      : undefined,
    readAt: {},
    messages: row.last_message_text
      ? [
          {
            id: 'preview',
            senderUid: row.last_sender_id ?? uid,
            text: row.last_message_text,
            timestampLabel: row.last_message_at
              ? new Date(row.last_message_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '',
          },
        ]
      : [],
  };
}

// ─────────────────────────────────────────────────────────────
// Conversations
// ─────────────────────────────────────────────────────────────

export async function getOrCreateConversation(
  currentUserId: string,
  otherUserId: string
): Promise<Conversation> {
  const { conversation } = await dmFetch<{ conversation: ConversationRow }>(
    '/api/dm/conversations',
    { method: 'POST', body: JSON.stringify({ otherUid: otherUserId }) }
  );
  return rowToAppConversation(conversation, currentUserId);
}

export async function listConversations(
  currentUserId: string
): Promise<Conversation[]> {
  const { conversations } = await dmFetch<{ conversations: ConversationRow[] }>(
    '/api/dm/conversations'
  );
  return (conversations ?? []).map((row) =>
    rowToAppConversation(row, currentUserId)
  );
}

// ─────────────────────────────────────────────────────────────
// Messages
// ─────────────────────────────────────────────────────────────

export async function fetchMessages(
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<DirectMessage[]> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.before) params.set('before', options.before);
  const query = params.toString() ? `?${params.toString()}` : '';
  const { messages } = await dmFetch<{ messages: MessageRow[] }>(
    `/api/dm/conversations/${encodeURIComponent(conversationId)}/messages${query}`
  );
  return (messages ?? []).map(rowToAppMessage);
}

/** Gift metadata carried by a `gift` DM message. */
export interface DmGiftPayload {
  giftId: string;
  giftName: string;
  giftCurrency: 'COIN' | 'DIAMOND';
  giftAmount: number;
  giftRecipientUid: string;
  giftRecipientName: string;
  giftRecipientDiamonds: number;
}

export async function sendMessage(params: {
  conversationId: string;
  receiverId: string;
  senderId: string;
  content: string;
  messageType?: 'text' | 'image' | 'voice' | 'file' | 'gift' | 'system';
  mediaUrl?: string;
  gift?: DmGiftPayload;
}): Promise<DirectMessage> {
  if ((params.messageType ?? 'text') === 'text') assertCleanText(params.content);
  const { message } = await dmFetch<{ message: MessageRow }>(
    `/api/dm/conversations/${encodeURIComponent(params.conversationId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        receiverId: params.receiverId,
        content: params.content,
        messageType: params.messageType ?? 'text',
        mediaUrl: params.mediaUrl ?? null,
        ...(params.gift ? { gift: params.gift } : {}),
      }),
    }
  );
  return rowToAppMessage(message);
}

export async function deleteMessage(messageId: string): Promise<void> {
  await dmFetch(`/api/dm/messages/${encodeURIComponent(messageId)}/delete`, {
    method: 'POST',
    body: '{}',
  });
}

export async function markConversationAsRead(
  conversationId: string,
  _currentUserId: string
): Promise<void> {
  // The server derives the reader from the verified Firebase token.
  await dmFetch(
    `/api/dm/conversations/${encodeURIComponent(conversationId)}/read`,
    { method: 'POST', body: '{}' }
  );
}

// ─────────────────────────────────────────────────────────────
// Realtime (server SSE stream)
// ─────────────────────────────────────────────────────────────

export function subscribeNewMessages(
  conversationId: string,
  onMessage: (message: DirectMessage) => void
): () => void {
  const state = getStream();
  const listener = (event: StreamEvent) => {
    if (event.type === 'message' && event.row.conversation_id === conversationId) {
      onMessage(rowToAppMessage(event.row));
    }
  };
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

export function subscribeConversationList(
  currentUserId: string,
  onConversationUpdate: (conversation: Conversation) => void
): () => void {
  const state = getStream();
  const listener = (event: StreamEvent) => {
    if (
      event.type === 'conversation' &&
      (event.row.user_one_id === currentUserId ||
        event.row.user_two_id === currentUserId)
    ) {
      onConversationUpdate(rowToAppConversation(event.row, currentUserId));
    }
  };
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
    releaseStream(state);
  };
}

// ─────────────────────────────────────────────────────────────
// Typing indicator (server broadcast; no DB table)
// ─────────────────────────────────────────────────────────────

const TYPING_THROTTLE_MS = 2000;
const typingSentAt = new Map<string, number>();

export function sendTyping(conversationId: string, _uid: string): void {
  const now = Date.now();
  if (now - (typingSentAt.get(conversationId) ?? 0) < TYPING_THROTTLE_MS) return;
  typingSentAt.set(conversationId, now);
  void dmFetch('/api/dm/typing', {
    method: 'POST',
    body: JSON.stringify({ conversationId }),
  }).catch(() => undefined);
}

/** Callback fires with the partner's uid while they type, null after 4s idle. */
export function subscribeTyping(
  conversationId: string,
  selfUid: string,
  onTyping: (uid: string | null) => void
): () => void {
  const state = getStream();
  let timeout: number | null = null;
  const listener = (event: StreamEvent) => {
    if (
      event.type !== 'typing' ||
      event.conversationId !== conversationId ||
      event.uid === selfUid
    ) {
      return;
    }
    onTyping(event.uid);
    if (timeout) window.clearTimeout(timeout);
    timeout = window.setTimeout(() => onTyping(null), 4000);
  };
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
    if (timeout) window.clearTimeout(timeout);
    releaseStream(state);
  };
}
