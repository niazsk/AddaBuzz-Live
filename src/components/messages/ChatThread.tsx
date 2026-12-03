import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/firebase';
import {
  Conversation,
  Message,
  sendMessage,
  markConversationAsRead,
  subscribeNewMessages,
} from '../../services/messagesService';
import { UserProfile } from '../types/app';
import { Avatar } from '../ui/Avatar';
import { formatRelativeMs } from '../../lib/chatService';
import { X } from 'lucide-react';

interface ChatThreadProps {
  conversationId: string;
}

export const ChatThread: React.FC<ChatThreadProps> = ({ conversationId }) => {
  const navigate = useNavigate();
  const [currentUserId, setCurrentUserId] = useState<string>('current-user-placeholder');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [typing, setTyping] = useState(false);

  // Set current user ID from Firebase auth on mount
  useEffect(() => {
    // In production, replace with: supabase.auth.getUser().then(res => setCurrentUserId(res.data.user?.id || ''));
    // For now, use a placeholder that will be replaced when Supabase Auth is fully wired.
    setCurrentUserId('current-user-placeholder');
  }, []);

  // Fetch initial messages when conversation changes
  useEffect(() => {
    if (!currentUserId || currentUserId === 'current-user-placeholder') {
      return;
    }
    fetchMessages(conversationId, { limit: 50 }).then((fetched) => {
      setMessages(fetched);
    });
  }, [conversationId, currentUserId]);

  // Subscribe to new messages in real-time
  useEffect(() => {
    if (!currentUserId || currentUserId === 'current-user-placeholder') {
      return;
    }
    const unsubscribe = subscribeNewMessages(conversationId, (newMessage) => {
      setMessages((prev) => {
        // Avoid duplicate if the new message is already the last one
        if (prev.at(-1)?.id === newMessage.id) return prev;
        const updated = [...prev, newMessage];
        // Keep only last 100 messages to prevent memory blowout
        return updated.slice(-100);
      });
    });
    return () => unsubscribe();
  }, [conversationId, currentUserId]);

  // Mark conversation as read when the component mounts (user enters the thread)
  useEffect(() => {
    if (!currentUserId || currentUserId === 'current-user-placeholder') {
      return;
    }
    markConversationAsRead(conversationId, currentUserId).then(() => {
      // After marking read, refetch messages to update UI badges
      fetchMessages(conversationId, { limit: 50 }).then((fetched) => {
        setMessages(fetched);
      });
    });
  }, [conversationId, currentUserId]);

  // Handle send message
  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || !conversationId || !currentUserId) {
      return;
    }
    setIsSending(true);
    try {
      await sendMessage({
        conversationId,
        receiverId: currentUserId, // In a 1-on-1, the other user is the receiver
        content: inputValue,
        messageType: 'text',
      });
      setInputValue('');
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <div className="flex border-b border-white/[0.08] pb-4">
        <button
          type="button"
          onClick={() => navigate('/messages')}
          className="flex items-center gap-2 px-4 py-2 text-sm text-slate-400 hover:bg-white/[0.04] transition-colors"
        >
          <X className="h-4 w-4" /> Back to Inbox
        </button>
        <h3 className="flex-1 font-medium text-lg">
          Chat {/* TODO: fetch other user name and display here */}
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4" style={{ scrollBehavior: 'auto' }}>
        {messages.length === 0 ? (
          <p className="text-slate-400 text-center py-12">
            Start the conversation by sending a message.
          </p>
        ) : messages.map((msg, index) => {
          const isMine = msg.sender_id === currentUserId;
          const time = formatRelativeMs(new Date(msg.created_at).getTime());

          return (
            <div
              key={index}
              className={`flex ${
                isMine ? 'justify-end' : 'justify-start'
              } items-center gap-3 ${isMine ? 'mr-0' : 'ml-0'}`}
            >
              <div
                className={`p-3 rounded-xl bg-white/[0.03] ${
                  isMine ? 'bg-fuchsia-500/[0.15] text-fuchsia-300' : 'bg-white/[0.04] text-white'
                }`}
              >
                <p className="truncate max-w-xs">{msg.content}</p>
                <span className="text-[9px] mt-1 {isMine ? 'text-white/80' : 'text-slate-400'}">
                  {time}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSend} className="p-4 border-t border-white/[0.08] bg-white/[0.02]">
        <div className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Type a message…"
            disabled={isSending}
            className="flex-1 rounded-border bg-white/[0.02] border border-white/[0.08] px-3 py-2 text-white focus:outline-none focus:bg-white/[0.05] transition-colors"
            maxLength={1000}
          />
          <button
            type="submit"
            disabled={isSending}
            className="px-4 py-2 rounded-border bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-medium text-sm transition-colors"
          >
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
};