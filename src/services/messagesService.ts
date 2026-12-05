import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { auth } from '../lib/firebase';
import { apiUrl } from '../lib/apiBase';
import type {
  Conversation,
  DirectMessage,
  MessageKind,
} from '../types/app';

// ─────────────────────────────────────────────────────────────
// Supabase client (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
// ─────────────────────────────────────────────────────────────
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// ─────────────────────────────────────────────────────────────
// Row shapes (match supabase/migrations/20261204000000_init_dm.sql)
// ─────────────────────────────────────────────────────────────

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
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

// ─────────────────────────────────────────────────────────────
// Auth bridge: Firebase session → Supabase session
// (/api/supabase/session verifies the Firebase ID token and
//  mints a Supabase JWT whose sub = Firebase UID, so
//  auth.uid() == Firebase UID inside every RLS policy.)
// ─────────────────────────────────────────────────────────────

let supabaseAuthPromise: Promise<void> | null = null;

export function ensureSupabaseAuth(): Promise<void> {
  if (!supabaseAuthPromise) {
    supabaseAuthPromise = (async () => {
      // Already have a valid Supabase session for this Firebase UID?
      const existing = await supabase.auth.getUser();
      const fbUid = auth.currentUser?.uid;
      if (existing.data.user && existing.data.user.id === fbUid) return;

      if (!fbUid) throw new Error('Sign in required.');
      const idToken = await auth.currentUser!.getIdToken(true);

      const res = await fetch(apiUrl('/api/supabase/session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) {
        throw new Error(
          res.status === 503
            ? 'Chat backend is not configured (SUPABASE_JWT_SECRET missing).'
            : 'Could not start secure chat session.'
        );
      }
      const { access_token: accessToken, refresh_token: refreshToken } =
        (await res.json()) as { access_token: string; refresh_token?: string };

      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken ?? accessToken,
      });
      if (error) throw error;
    })().catch((err) => {
      supabaseAuthPromise = null; // allow retry on the next call
      throw err;
    });
  }
  return supabaseAuthPromise;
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
  return up === 'IMAGE' || up === 'VOICE' || up === 'FILE'
    ? (up as MessageKind)
    : 'TEXT';
}

function rowToAppMessage(row: MessageRow): DirectMessage {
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

/** Get or create the 1-on-1 conversation between two users (unique pair). */
export async function getOrCreateConversation(
  currentUserId: string,
  otherUserId: string
): Promise<Conversation> {
  await ensureSupabaseAuth();
  const [userOne, userTwo] = normalizeUserPair(currentUserId, otherUserId);

  const { data, error } = await supabase
    .from('conversations')
    .upsert(
      { user_one_id: userOne, user_two_id: userTwo },
      { onConflict: 'user_one_id,user_two_id' }
    )
    .select()
    .single();

  if (error) throw error;
  return rowToAppConversation(data as ConversationRow, currentUserId);
}

/** All conversations for the current user, newest first (app shape). */
export async function listConversations(
  currentUserId: string
): Promise<Conversation[]> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .or(`user_one_id.eq.${currentUserId},user_two_id.eq.${currentUserId}`)
    .order('last_message_at', { ascending: false, nullsFirst: false });

  if (error) throw error;
  return ((data as ConversationRow[]) ?? []).map((row) =>
    rowToAppConversation(row, currentUserId)
  );
}

// ─────────────────────────────────────────────────────────────
// Messages
// ─────────────────────────────────────────────────────────────

/** Messages for a conversation, oldest first (app shape). */
export async function fetchMessages(
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<DirectMessage[]> {
  await ensureSupabaseAuth();
  let builder = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (options?.before) builder = builder.lt('created_at', options.before);
  if (options?.limit) builder = builder.limit(options.limit);

  const { data, error } = await builder;
  if (error) throw error;
  return ((data as MessageRow[]) ?? []).map(rowToAppMessage);
}

/** Send a message. The DB trigger updates the conversation row. */
export async function sendMessage(params: {
  conversationId: string;
  receiverId: string;
  senderId: string;
  content: string;
  messageType?: 'text' | 'image' | 'voice' | 'file' | 'gift' | 'system';
  mediaUrl?: string;
}): Promise<DirectMessage> {
  await ensureSupabaseAuth();
  const {
    conversationId,
    receiverId,
    senderId,
    content,
    messageType = 'text',
    mediaUrl,
  } = params;

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      receiver_id: receiverId,
      content,
      message_type: messageType,
      media_url: mediaUrl ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return rowToAppMessage(data as MessageRow);
}

/** Unsend: the sender removes their own message (DELETE policy = sender). */
export async function deleteMessage(messageId: string): Promise<void> {
  await ensureSupabaseAuth();
  const { error } = await supabase.from('messages').delete().eq('id', messageId);
  if (error) throw error;
}

/** Mark every unread message addressed to me in this conversation as read. */
export async function markConversationAsRead(
  conversationId: string,
  currentUserId: string
): Promise<void> {
  await ensureSupabaseAuth();
  const { error } = await supabase
    .from('messages')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('receiver_id', currentUserId)
    .eq('is_read', false);

  if (error) throw error;

  // Reset my unread counter (which column depends on my seat in the pair).
  const { data: conv, error: convError } = await supabase
    .from('conversations')
    .select('user_one_id, user_two_id')
    .eq('id', conversationId)
    .single();

  if (convError || !conv) return;
  const isUserOne = conv.user_one_id === currentUserId;
  await supabase
    .from('conversations')
    .update(isUserOne ? { unread_count_one: 0 } : { unread_count_two: 0 })
    .eq('id', conversationId);
}

// ─────────────────────────────────────────────────────────────
// Realtime
// ─────────────────────────────────────────────────────────────

/** Live message INSERTs for one conversation (app shape). */
export function subscribeNewMessages(
  conversationId: string,
  onMessage: (message: DirectMessage) => void
): () => void {
  let unsub: () => void = () => undefined;
  let alive = true;

  void ensureSupabaseAuth()
    .then(() => {
      if (!alive) return;
      const channel = supabase
        .channel(`dm_messages_${conversationId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => onMessage(rowToAppMessage(payload.new as MessageRow))
        )
        .subscribe();
      unsub = () => void supabase.removeChannel(channel);
    })
    .catch(() => undefined);

  return () => {
    alive = false;
    unsub();
  };
}

/** Live conversation-row changes (new messages / unread resets). */
export function subscribeConversationList(
  currentUserId: string,
  onConversationUpdate: (conversation: Conversation) => void
): () => void {
  let unsub: () => void = () => undefined;
  let alive = true;

  void ensureSupabaseAuth()
    .then(() => {
      if (!alive) return;
      const channel = supabase
        .channel(`dm_conversations_${currentUserId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'conversations' },
          (payload) => {
            const row = (payload.new ?? payload.old) as ConversationRow | null;
            if (
              row &&
              (row.user_one_id === currentUserId ||
                row.user_two_id === currentUserId)
            ) {
              onConversationUpdate(rowToAppConversation(row, currentUserId));
            }
          }
        )
        .subscribe();
      unsub = () => void supabase.removeChannel(channel);
    })
    .catch(() => undefined);

  return () => {
    alive = false;
    unsub();
  };
}

// ─────────────────────────────────────────────────────────────
// Typing indicator — Supabase Realtime Broadcast (no table)
// ─────────────────────────────────────────────────────────────

const TYPING_THROTTLE_MS = 2000;
const typingSentAt = new Map<string, number>();
const typingChannels = new Map<string, ReturnType<SupabaseClient['channel']>>();

async function getTypingChannel(conversationId: string) {
  await ensureSupabaseAuth();
  let ch = typingChannels.get(conversationId);
  if (!ch) {
    ch = supabase.channel(`dm_typing_${conversationId}`);
    typingChannels.set(conversationId, ch);
  }
  return ch;
}

export function sendTyping(conversationId: string, uid: string): void {
  void (async () => {
    try {
      const channel = await getTypingChannel(conversationId);
      if (channel.state !== 'joined') {
        await new Promise<void>((resolve) => {
          channel.subscribe((status) => {
            if (status === 'SUBSCRIBED') resolve();
          });
          window.setTimeout(resolve, 2000);
        });
      }
      const now = Date.now();
      if (now - (typingSentAt.get(conversationId) ?? 0) < TYPING_THROTTLE_MS) return;
      typingSentAt.set(conversationId, now);
      await channel.send({ type: 'broadcast', event: 'typing', payload: { uid } });
    } catch {
      /* typing is best-effort */
    }
  })();
}

/** Callback fires with the partner's uid while they type, null after 4s idle. */
export function subscribeTyping(
  conversationId: string,
  selfUid: string,
  onTyping: (uid: string | null) => void
): () => void {
  let timeout: number | null = null;
  let unsub: () => void = () => undefined;
  let alive = true;

  void (async () => {
    const channel = await getTypingChannel(conversationId);
    if (!alive) return;
    channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const uid = (payload as { uid?: string })?.uid;
      if (!uid || uid === selfUid) return;
      onTyping(uid);
      if (timeout) window.clearTimeout(timeout);
      timeout = window.setTimeout(() => onTyping(null), 4000);
    });
    if (channel.state !== 'joined') {
      channel.subscribe();
    }
    unsub = () => {
      if (timeout) window.clearTimeout(timeout);
      void supabase.removeChannel(channel);
      typingChannels.delete(conversationId);
    };
  })().catch(() => undefined);

  return () => {
    alive = false;
    unsub();
  };
}
