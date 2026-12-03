import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Conversation, Message } from '../types/app';

// Initialize Supabase client using environment variables
// Follow the project's existing convention: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://your-project.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'your-anon-key';

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Conversation interface matches the Supabase schema.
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
 * Message interface matches the Supabase schema.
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
  read_at?: string | null; // ISO timestamp, null if not read
  created_at: string;
}

/**
 * Helper to canonicalize a user pair so (a, b) and (b, a) map to the same conversation.
 * Returns [smallerId, largerId] so the CHECK constraint (user_one_id < user_two_id) is always satisfied.
 */
export function normalizeUserPair(uid1: string, uid2: string): [string, string] {
  return uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
}

/**
 * Get or create a 1-on-1 conversation between currentUser and anotherUser.
 * Returns the conversation record.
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
      { ignoreDuplicate: true } // avoid unique constraint violations; we use the CHECK
    }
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
 * List all conversations for the current user, sorted by last message timestamp descending.
 * Includes unread counts per participant.
 */
export async function listConversations(
  currentUserId: string
): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .or(`user_one_id.eq.${currentUserId},user_two_id.eq.${currentUserId}`)
    .order('last_message_at', { ascending: false });

  if (error) {
    console.error('Error listing conversations:', error);
    throw error;
  }

  return (data as Conversation[]) || [];
}

/**
 * Fetch messages for a given conversation, ordered by created_at ascending.
 * Supports pagination with `before` cursor (message ID).
 */
export async function fetchMessages(
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<Message[]> {
  let query = supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: true });

  if (options?.before) {
    query = query.lt('created_at', options.before);
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching messages:', error);
    throw error;
  }

  return data as Message[];
}

/**
 * Send a new message in a conversation.
 * Creates the message row and, via trigger, updates the conversation's
 * last_message_text, last_message_at, last_sender_id, and receiver's unread count.
 *
 * If the conversation does not yet exist, it will be created automatically
 * by the upsert in getOrCreateConversation (called by the caller if needed).
 */
export async function sendMessage({
  conversationId,
  receiverId,
  content,
  messageType = 'text',
  mediaUrl?: string,
}: {
  conversationId: string;
  receiverId: string;
  content: string;
  messageType?: 'text' | 'image' | 'system';
  mediaUrl?: string;
}): Promise<Message> {
  const senderId = (await supabase.auth.getUser()).data.user?.id || '';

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

  // Optimistically update the conversation's last_message fields.
  // This mirrors the Supabase trigger behavior on the client side.
  if (data) {
    await supabase
      .from('conversations')
      .update({
        last_message_text: data.content,
        last_message_at: data.created_at,
        last_sender_id: data.sender_id,
        // Increment the receiver's unread count.
        // We determine which column based on whether the receiver matches user_one or user_two;
        // since we don't have the conversation row here, we'll leave that to the
        // caller (e.g., after fetchConversations refetches the row).
      })
      .eq('id', conversationId);

    // Note: The server-side trigger handles unread count increment automatically.
  }

  return data as Message;
}

/**
 * Mark a specific message as read, and reset the conversation's unread count
 * for the current user.
 *
 * After calling this, the caller should refetch the conversation list so the
 * unread badges update correctly.
 */
export async function markConversationAsRead(
  conversationId: string,
  currentUserId: string
): Promise<void> {
  // 1. Mark the specific message as read
  const { error: msgError } = await supabase
    .from('messages')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('receiver_id', currentUserId);

  if (msgError) {
    console.error('Error marking message read:', msgError);
    throw msgError;
  }

  // 2. Reset the current user's unread count on the conversation
  // We need to figure which unread_count column to reset (unread_count_one or unread_count_two).
  // Since the conversation row has the CHECK (user_one_id < user_two_id), we can
  // determine the correct column by comparing user IDs.
  const { data: conv } = await supabase
    .from('conversations')
    .select('user_one_id, user_two_id')
    .eq('id', conversationId)
    .single();

  if (conv) {
    const [userOne, userTwo] = normalizeUserPair(currentUserId, conv.user_one_id);
    // If currentUserId matches user_one, reset unread_count_one; else reset unread_count_two.
    // But we don't know the ordering from the conversation row alone without the pair.
    // A simpler approach: just set both to 0 or let the trigger handle it.
    // Here we'll set the appropriate column based on a direct comparison.
    const isUserOne = conv.user_one_id === currentUserId;
    await supabase
      .from('conversations')
      .update(isUserOne ? { unread_count_one: 0 } : { unread_count_two: 0 })
      .eq('id', conversationId);
  }
}

/**
 * Subscribe to new messages in the currently open conversation.
 * Calls the callback whenever a new message is inserted.
 * Returns an unsubscribe function.
 */
export function subscribeNewMessages(
  conversationId: string,
  onMessage: (message: Message) => void
): () => void {
  return supabase
    .from('messages')
    .on(
      'INSERT',
      { event: '*', schema: 'public', table: 'messages' },
      (payload: any) => {
        // Filter: only notify if the new message belongs to the watched conversation
        if (payload.new.conversation_id === conversationId) {
          onMessage(payload.new as Message);
        }
      }
    )
    .subscribe();

  // Note: In a real app, you might also want to subscribe to conversation
  // updates (last_message_text, last_message_at, unread_count changes)
  // via the conversations table's INSERT/UPDATE triggers.
}

/**
 * Subscribe to conversation list updates.
 * Calls the callback whenever a conversation's last_message_at changes
 * (i.e., a new message was inserted).
 *
 * Returns an unsubscribe function.
 */
export function subscribeConversationList(
  currentUserId: string,
  onConversationUpdate: (conversation: Conversation) => void
): () => void {
  return supabase
    .from('conversations')
    .on(
      'UPDATE',
      { event: '*', schema: 'public', table: 'conversations' },
      (payload: any) => {
        // Filter: only notify if the update involves the current user's conversations
        const { new: newConv } = payload;
        if (
          conv.user_one_id === currentUserId ||
          conv.user_two_id === currentUserId
        ) {
          onConversationUpdate(newConv as Conversation);
        }
      }
    )
    .subscribe();

  // Initial fetch to prime the UI
  // (caller should call listConversations and iterate)
  return () => {};
}