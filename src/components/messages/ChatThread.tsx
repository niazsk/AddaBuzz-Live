import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { formatRelativeMs } from '../../lib/chatService';
import {
  Message,
  fetchMessages,
  markConversationAsRead,
  sendMessage,
  subscribeNewMessages,
} from '../../services/messagesService';

interface ChatThreadProps {
  conversationId: string;
  currentUserId: string;
  partnerId: string;
  onBack: () => void;
}

/** 1-on-1 chat thread for the Supabase-backed private messages feature. */
export const ChatThread: React.FC<ChatThreadProps> = ({
  conversationId,
  currentUserId,
  partnerId,
  onBack,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Initial fetch + mark read when entering the thread.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        await markConversationAsRead(conversationId, currentUserId);
        const fetched = await fetchMessages(conversationId, { limit: 50 });
        if (!cancelled) setMessages(fetched);
      } catch (err) {
        console.error('Thread load failed:', err);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [conversationId, currentUserId]);

  // Realtime new-message subscription.
  useEffect(() => {
    const unsubscribe = subscribeNewMessages(conversationId, (incoming) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming].slice(-100);
      });
    });
    return unsubscribe;
  }, [conversationId]);

  // Auto-scroll to the newest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSend = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const text = inputValue.trim();
      if (!text || isSending) return;
      setIsSending(true);
      setInputValue('');
      try {
        const sent = await sendMessage({
          conversationId,
          receiverId: partnerId,
          content: text,
          messageType: 'text',
        });
        setMessages((prev) =>
          prev.some((m) => m.id === sent.id) ? prev : [...prev, sent].slice(-100)
        );
      } catch (err) {
        console.error('Failed to send message:', err);
      } finally {
        setIsSending(false);
      }
    },
    [conversationId, inputValue, isSending, partnerId]
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.08] px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to inbox"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-white/[0.08]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <Avatar name={partnerId.slice(0, 2).toUpperCase()} size="sm" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
          {partnerId}
        </p>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4"
      >
        {messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Start the conversation by sending a message.
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-3 py-2 ${
                    isMine
                      ? 'bg-fuchsia-500/25 text-fuchsia-50'
                      : 'bg-white/[0.06] text-white'
                  }`}
                >
                  <p className="break-words text-sm">{msg.content}</p>
                  <p
                    className={`mt-1 text-right text-[9px] tabular-nums ${
                      isMine ? 'text-fuchsia-200/80' : 'text-slate-400'
                    }`}
                  >
                    {formatRelativeMs(new Date(msg.created_at).getTime())}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="shrink-0 border-t border-white/[0.08] bg-white/[0.02] p-3"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Type a message…"
            disabled={isSending}
            maxLength={1000}
            className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-fuchsia-400/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !inputValue.trim()}
            aria-label="Send message"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white transition-transform active:scale-95 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};