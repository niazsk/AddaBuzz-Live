import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/firebase'; // reuse Firebase auth; Supabase client initialized in messagesService
import { Conversation, Message, normalizeUserPair, getOrCreateConversation, listConversations, fetchMessages, markConversationAsRead } from '../../services/messagesService';
import { UserProfile } from '../types/app';
import { Avatar } from '../ui/Avatar';
import { formatRelativeMs } from '../../lib/chatService';
import { Search } from 'lucide-react';

interface ConversationPreview {
  id: string;
  otherUserId: string;
  otherUser?: UserProfile;
  lastMessage?: Message;
  unreadCount: number;
}

export const MessagesInbox: React.FC = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Get current user from Firebase auth (supabase uses its own, but we align with existing auth)
  useEffect(() => {
    // In a full Supabase-integration, we'd use supabase.auth.getUser().
    // For now, align with the existing Firebase currentUser flow.
    // The App.tsx provides currentUser via context; we'll use a simple check.
    // TODO: Replace with supabase.auth.getUser() when Supabase Auth is fully wired.
    const user = supabase?.auth?.getUser?.();
    // Since supabase is the client instance, we'll rely on the App context elsewhere.
    // For this inbox, we'll fetch conversations assuming the user is known.
    // In a production deployment, replace with proper auth state.
    setCurrentUser('current-user-placeholder'); // Replace with real auth ID
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    // Fetch all conversations for this user
    listConversations(currentUser).then((convList) => {
      // Enrich with last message and unread count per conversation
      const enriched = convList.map((conv) => {
        // Determine which unread count to show based on participant pair
        const [userOne, userTwo] = normalizeUserPair(currentUserId, conv.user_one_id);
        const unreadCount = userOne === currentUserId ? conv.unread_count_one : conv.unread_count_two;

        return {
          id: conv.id,
          otherUserId:
            conv.user_one_id === currentUserId ? conv.user_two_id : conv.user_one_id,
          lastMessage: conv.last_message_text
            ? {
                id: '',
                conversation_id: conv.id,
                sender_id: conv.last_sender_id || currentUserId,
                receiver_id: currentUserId,
                content: conv.last_message_text,
                message_type: 'text',
                is_read: false,
                created_at: conv.last_message_at || new Date().toISOString(),
              } : undefined,
          unreadCount,
        } as ConversationPreview;
      });

      setConversations(enriched.filter((c) => {
        if (searchQuery.trim()) {
          const searchLower = searchQuery.trim().toLowerCase();
          return (
            (c.otherUserId && c.otherUserId.toLowerCase().includes(searchLower)) ||
            (c.lastMessage?.content?.toLowerCase().includes(searchLower))
          );
        }
        return true;
      }));

      setIsLoading(false);
    });
  }, [currentUser, searchQuery]);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      // Mark conversation as read when opened
      markConversationAsRead(conversationId, currentUser || '').then(() => {
        navigate(`/messages/${conversationId}`);
      });
    },
    [navigate, currentUser]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  if (!currentUser || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 text-slate-400">
        <span className="text-lg">Loading messages inbox…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4 md:p-6">
      <header className="mb-6 border-b border-white/[0.08] pb-4">
        <h2 className="text-2xl font-bold tracking-tighter">Messages</h2>
        <Search className="ml-3 w-24 h-8 rounded-md bg-white/[0.06] border border-white/[0.08] pl-3 focus:bg-white/[0.03] focus:outline-none transition-colors" placeholder="Search chats or users…" onChange={handleSearchChange} />
        {/* TODO: Add "New Message" CTA button */}
      </header>

      <div className="space-y-4">
        {isLoading ? (
          <div className="animate-bounce flex h-12 w-12 rounded-full bg-white/[0.06] border border-white/[0.08] items-center justify-center mx-auto">
            <span className="text-[9px]" /> {/* spinner placeholder */}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-slate-400 text-center">
            <span className="text-xl">No conversations yet.</span>
            <p className="mt-2">Send a message to get started.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className="group rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 hover:bg-white/[0.05] transition-colors cursor-pointer select-none"
                onClick={() => handleSelectConversation(conv.id)}
              >
                <div className="flex items-start gap-3">
                  <Avatar
                    name={conv.otherUserId ? 'Guest' : 'User'}
                    color={['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#a78bfa'][Math.floor(Math.random() * 5)]}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm line-clamp-1">{conv.otherUserId}</p>
                    {conv.lastMessage && (
                      <p className="text-[9px] text-slate-400 line-clamp-1 mt-0.5">
                        {formatRelativeMs(
                          new Date(conv.lastMessage.created_at).getTime()
                        )} · {conv.lastMessage.content.slice(0, 40)}{'…'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Unread badge */}
                {conv.unreadCount > 0 && (
                  <span
                    className="absolute right-2 top-2 rounded-full bg-red-500 text-xs text-white min-w-3 h-3 flex items-center justify-center"
                  >
                    {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};