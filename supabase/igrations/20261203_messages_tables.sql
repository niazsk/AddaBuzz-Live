-- Supabase Migration: Create conversations and messages tables for Private Messages feature
-- This migration creates the data layer for 1-on-1 direct messaging

-- ============================================================
-- conversations table
-- Stores 1-on-1 conversation threads with normalized participant pair
-- ============================================================

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_one_id UUID NOT NULL,
  user_two_id UUID NOT NULL,
  last_message_text TEXT,
  last_message_at TIMESTAMPTZ,
  last_sender_id UUID,
  unread_count_one INTEGER DEFAULT 0,
  unread_count_two INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  -- Constraint: ensures each unordered pair exists only once,
  -- with user_one_id < user_two_id for canonical ordering
  CHECK (user_one_id < user_two_id),

  -- Unique pair constraint: lets getOrCreateConversation upsert with
  -- onConflict: 'user_one_id,user_two_id' without creating duplicates
  CONSTRAINT conversations_pair_unique UNIQUE (user_one_id, user_two_id)
);

-- Indexes for fast conversation lookup and sorting by recency
CREATE INDEX IF NOT EXISTS idx_conversations_user_one_last_msg
  ON conversations(user_one_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_user_two_last_msg
  ON conversations(user_two_id, last_message_at DESC);

-- ============================================================
-- messages table
-- Stores individual messages within a conversation
-- ============================================================

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  receiver_id UUID NOT NULL,
  content TEXT,
  message_type TEXT NOT NULL CHECK (message_type IN ('text', 'image', 'system')),
  media_url TEXT, -- optional attachment URL for image messages
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Index for fast message retrieval per conversation, ordered by creation
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages(conversation_id, created_at ASC);

-- ============================================================
-- Row Level Security (RLS) Policies
-- Ensure only authenticated participants can access their conversations/messages
-- ============================================================

-- Enable RLS
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Conversations policies: only participants can SELECT/INSERT/UPDATE
CREATE POLICY conversations_select_policy ON conversations FOR SELECT USING (
  user_one_id = auth.uid() OR user_two_id = auth.uid()
);

CREATE POLICY conversations_insert_policy ON conversations FOR INSERT WITH CHECK (
  user_one_id = auth.uid() OR user_two_id = auth.uid()
);

CREATE POLICY conversations_update_policy ON conversations FOR UPDATE USING (
  user_one_id = auth.uid() OR user_two_id = auth.uid()
);

-- Messages policies: sender can INSERT, both participants can SELECT
CREATE POLICY messages_select_policy ON messages FOR SELECT USING (
  sender_id = auth.uid() OR receiver_id = auth.uid()
);

CREATE POLICY messages_insert_policy ON messages FOR INSERT WITH CHECK (
  sender_id = auth.uid()
);

-- ============================================================
-- Optional: Realtime publication
-- Add tables to supabase_realtime publication for live updates
-- ============================================================

-- To enable realtime, run: UPDATE pg_publication SET pubname = 'supabase_realtime' WHERE pubname = 'default';
-- Then: ALTER PUBLICATION supabase_realtime ADD TABLE conversations, messages;

-- ============================================================
-- Helper: Upsert conversation (create or get existing)
-- ============================================================

-- This SQL can be used in an RPC to safely get-or-create a conversation:
--
-- INSERT INTO conversations (user_one_id, user_two_id)
-- VALUES (least(:uid1, :uid2), greatest(:uid1, :uid2))
-- ON CONFLICT DO NOTHING
-- RETURNING *;