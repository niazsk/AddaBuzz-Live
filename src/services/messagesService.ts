import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Initialize Supabase client using environment variables
// (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env)
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ??
  'https://your-project.supabase.co';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? 'your-anon-key';

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Conversation row shape (matches the Supabase `conversations` table).
 * user_one_id < user_two_id is enforced by a CHECK constraint.
 */
export interface Conversation {
  id: string;
  user_one_id: string;
  user_two_id: string;
  last_message_text?: string | null;
  last_message_at?: string | null; // ISO timestamp
  last_sender_id?: string | null;
  unread_count_one: number;
  unread_count_two: number;
  created_at: string;
  updated_at: string;
}

/**
 * Message row shape (matches the Supabase `messages` table).
 */
export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  message_type: 'text' | 'image' | 'system';
  media_url?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

/**
 * Canonicalize a user pair so (a, b) and (b, a) map to the same conversation.
 * Guarantees the CHECK constraint (user_one_id < user_two_id) is satisfied.
 */
export function normalizeUserPair(uid1: string, uid2: string): [string, string] {
  return uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
}

/**
 * Get or create a 1-on-1 conversation between two users.
 * The unique pair constraint keeps duplicate conversations out.
 */
export async function getOrCreateConversation(
  currentUserId: string,
  otherUserId: string
): Promise<Conversation> {
  const [userOne, userTwo] = normalizeUserPair(currentUserId, otherUserId);

  const { data, error } = await supabase
    .from('conversations')
    .upsert(
      { user_one_id: userOne, user_two_id: userTwo },
      { onConflict: 'user_one_id,user_two_id' }
    )
    .select()
    .single();

  if (error) {
    console.error('Error getting/creating conversation:', error);
    throw error;
  }

  return data as Conversation;
}

/**
 * List all conversations for the current user, newest first.
 */
export async function listConversations(
  currentUserId: string
): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .or(`user_one_id.eq.${currentUserId},user_two_id.eq.${currentUserId}`)
    .order('last_message_at', { ascending: false, nullsFirst: false });

  if (error) {
    console.error('Error listing conversations:', error);
    throw error;
  }

  return (data as Conversation[]) ?? [];
}

/**
 * Fetch messages for a conversation, oldest first.
 * Supports pagination with a `before` ISO-timestamp cursor.
 */
export async function fetchMessages(
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<Message[]> {
  let builder = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (options?.before) {
    builder = builder.lt('created_at', options.before);
  }
  if (options?.limit) {
    builder = builder.limit(options.limit);
  }

  const { data, error } = await builder;

  if (error) {
    console.error('Error fetching messages:', error);
    throw error;
  }

  return (data as Message[]) ?? [];
}

/**
 * Send a message into a conversation.
 * The DB trigger updates last_message_* and the receiver's unread count.
 */
export async function sendMessage(params: {
  conversationId: string;
  receiverId: string;
  content: string;
  messageType?: 'text' | 'image' | 'system';
  mediaUrl?: string;
}): Promise<Message> {
  const {
    conversationId,
    receiverId,
    content,
    messageType = 'text',
    mediaUrl,
  } = params;

  const senderId = (await supabase.auth.getUser()).data.user?.id ?? '';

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

  if (error) {
    console.error('Error sending message:', error);
    throw error;
  }

  return data as Message;
}

/**
 * Mark all messages sent to `currentUserId` in this conversation as read
 * and reset that user's unread count on the conversation row.
 */
export async function markConversationAsRead(
  conversationId: string,
  currentUserId: string
): Promise<void> {
  const { error: msgError } = await supabase
    .from('messages')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('receiver_id', currentUserId)
    .eq('is_read', false);

  if (msgError) {
    console.error('Error marking messages read:', msgError);
    throw msgError;
  }

  // Reset the reader's own unread counter (column depends on seat in the pair).
  const { data: conv, error: convError } = await supabase
    .from('conversations')
    .select('user_one_id, user_two_id')
    .eq('id', conversationId)
    .single();

  if (convError) {
    console.error('Error fetching conversation for read reset:', convError);
    return;
  }

  if (conv) {
    const isUserOne = conv.user_one_id === currentUserId;
    const { error: resetError } = await supabase
      .from('conversations')
      .update(isUserOne ? { unread_count_one: 0 } : { unread_count_two: 0 })
      .eq('id', conversationId);

    if (resetError) {
      console.error('Error resetting unread count:', resetError);
    }
  }
}

/**
 * Realtime: subscribe to INSERTs on `messages` for one conversation.
 * Returns an unsubscribe function that removes the channel cleanly.
 */
export function subscribeNewMessages(
  conversationId: string,
  onMessage: (message: Message) => void
): () => void {
  const channel = supabase
    .channel(`messages_${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        onMessage(payload.new as Message);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * Realtime: subscribe to INSERT/UPDATEs on `conversations` involving the
 * current user (new messages, unread-count changes).
 */
export function subscribeConversationList(
  currentUserId: string,
  onConversationUpdate: (conversation: Conversation) => void
): () => void {
  const channel = supabase
    .channel(`conversations_${currentUserId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'conversations' },
      (payload) => {
        const row = (payload.new ?? payload.old) as Conversation | null;
        if (
          row &&
          (row.user_one_id === currentUserId ||
            row.user_two_id === currentUserId)
        ) {
          onConversationUpdate(row);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}