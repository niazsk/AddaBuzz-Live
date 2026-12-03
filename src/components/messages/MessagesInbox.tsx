import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, MessageSquare } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { formatRelativeMs } from '../../lib/chatService';
import {
  Conversation,
  Message,
  listConversations,
  markConversationAsRead,
  subscribeConversationList,
} from '../../services/messagesService';

interface ConversationPreview {
  id: string;
  otherUserId: string;
  lastMessage?: Message;
  unreadCount: number;
}

interface MessagesInboxProps {
  currentUserId: string;
  /** Opens the 1-on-1 thread for a conversation. */
  onOpenConversation: (conversationId: string, partnerId: string) => void;
}

/** Inbox list for the Supabase-backed 1-on-1 private messages feature. */
export const MessagesInbox: React.FC<MessagesInboxProps> = ({
  currentUserId,
  onOpenConversation,
}) => {
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const convList = await listConversations(currentUserId);
      const enriched: ConversationPreview[] = convList.map((conv: Conversation) => {
        const isUserOne = conv.user_one_id === currentUserId;
        const unreadCount = isUserOne ? conv.unread_count_one : conv.unread_count_two;
        const lastMessage: Message | undefined = conv.last_message_text
          ? {
              id: '',
              conversation_id: conv.id,
              sender_id: conv.last_sender_id ?? currentUserId,
              receiver_id: currentUserId,
              content: conv.last_message_text,
              message_type: 'text',
              is_read: false,
              created_at: conv.last_message_at ?? new Date().toISOString(),
            }
          : undefined;
        return {
          id: conv.id,
          otherUserId: isUserOne ? conv.user_two_id : conv.user_one_id,
          lastMessage,
          unreadCount,
        };
      });
      setConversations(enriched);
    } catch (err) {
      console.error('Inbox load failed:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return;
    void refresh();
    // Live updates when a conversation row changes (new message / unread reset).
    const unsubscribe = subscribeConversationList(currentUserId, () => {
      void refresh();
    });
    return unsubscribe;
  }, [currentUserId, refresh]);

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.otherUserId.toLowerCase().includes(q) ||
        (c.lastMessage?.content ?? '').toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const handleOpen = useCallback(
    (conv: ConversationPreview) => {
      void markConversationAsRead(conv.id, currentUserId).catch(() => undefined);
      onOpenConversation(conv.id, conv.otherUserId);
    },
    [currentUserId, onOpenConversation]
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.08] px-4 py-3">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search chats…"
          className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {isLoading ? (
          <p className="py-10 text-center text-xs text-slate-500">Loading chats…</p>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <MessageSquare className="h-8 w-8 text-slate-600" />
            <p className="text-sm text-slate-400">No conversations yet.</p>
            <p className="text-xs text-slate-500">Send a message to get started.</p>
          </div>
        ) : (
          visible.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => handleOpen(conv)}
              className="flex w-full items-center gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition-colors hover:bg-white/[0.04]"
            >
              <Avatar
                name={conv.otherUserId.slice(0, 2).toUpperCase()}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-white">
                    {conv.otherUserId}
                  </p>
                  {conv.lastMessage && (
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {formatRelativeMs(new Date(conv.lastMessage.created_at).getTime())}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-slate-400">
                    {conv.lastMessage?.content ?? 'Say hello 👋'}
                  </p>
                  {conv.unreadCount > 0 && (
                    <span className="shrink-0 rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-white">
                      {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};