-- ============================================================
-- AddaBuzz Live — DM Conversations & Messages (Supabase)
-- Run this whole file in: Supabase Dashboard → SQL Editor
--
-- Key facts:
--   • User IDs are FIREBASE UIDs (text, NOT uuid) — e.g. tG22GKrATiSw7hgOo4sZbEv72x23
--   • Auth bridge: the app mints a Supabase JWT (sub = Firebase UID) via
--     /api/supabase/session, so (auth.jwt()->>'sub') == Firebase UID inside RLS.
--   • A SECURITY DEFINER trigger keeps conversations.last_message_* and
--     unread counts in sync on every message INSERT.
--   • Realtime publication includes both tables so postgres_changes works.
-- ============================================================

-- ============================================================
-- conversations table
-- ============================================================

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_one_id TEXT NOT NULL,
  user_two_id TEXT NOT NULL,
  last_message_text TEXT,
  last_message_at TIMESTAMPTZ,
  last_sender_id TEXT,
  unread_count_one INTEGER NOT NULL DEFAULT 0,
  unread_count_two INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One row per unordered pair; user_one_id < user_two_id (TEXT compare)
  CHECK (user_one_id <> user_two_id),
  CONSTRAINT conversations_pair_unique UNIQUE (user_one_id, user_two_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_one_last_msg
  ON conversations(user_one_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_user_two_last_msg
  ON conversations(user_two_id, last_message_at DESC);

-- ============================================================
-- messages table
-- ============================================================

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  content TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('text', 'image', 'voice', 'file', 'gift', 'system')),
  media_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages(conversation_id, created_at ASC);

-- Fast "mark all read" updates
CREATE INDEX IF NOT EXISTS idx_messages_conversation_receiver_unread
  ON messages(conversation_id, receiver_id, is_read);

-- ============================================================
-- Trigger: keep conversations.last_message_* + unread counts in sync
-- Runs as SECURITY DEFINER so it bypasses RLS inside user statements.
-- ============================================================

CREATE OR REPLACE FUNCTION handle_dm_message_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  conv_row conversations%ROWTYPE;
BEGIN
  SELECT * INTO conv_row FROM conversations WHERE id = NEW.conversation_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  UPDATE conversations SET
    last_message_text = NEW.content,
    last_message_at   = NEW.created_at,
    last_sender_id    = NEW.sender_id,
    unread_count_one  = CASE WHEN conv_row.user_one_id = NEW.receiver_id
                             THEN conv_row.unread_count_one + 1
                             ELSE conv_row.unread_count_one END,
    unread_count_two  = CASE WHEN conv_row.user_two_id = NEW.receiver_id
                             THEN conv_row.unread_count_two + 1
                             ELSE conv_row.unread_count_two END,
    updated_at        = now()
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dm_message_insert ON messages;
CREATE TRIGGER trg_dm_message_insert
  AFTER INSERT ON messages
  FOR EACH ROW EXECUTE FUNCTION handle_dm_message_insert();

-- ============================================================
-- Row Level Security
-- (auth.jwt()->>'sub') == Firebase UID (bridged via /api/supabase/session)
-- ============================================================

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- conversations: participants see and manage their own rows
DROP POLICY IF EXISTS conversations_select_policy ON conversations;
CREATE POLICY conversations_select_policy ON conversations FOR SELECT USING (
  user_one_id = (auth.jwt()->>'sub') OR user_two_id = (auth.jwt()->>'sub')
);

DROP POLICY IF EXISTS conversations_insert_policy ON conversations;
CREATE POLICY conversations_insert_policy ON conversations FOR INSERT WITH CHECK (
  user_one_id = (auth.jwt()->>'sub') OR user_two_id = (auth.jwt()->>'sub')
);

DROP POLICY IF EXISTS conversations_update_policy ON conversations;
CREATE POLICY conversations_update_policy ON conversations FOR UPDATE USING (
  user_one_id = (auth.jwt()->>'sub') OR user_two_id = (auth.jwt()->>'sub')
) WITH CHECK (
  user_one_id = (auth.jwt()->>'sub') OR user_two_id = (auth.jwt()->>'sub')
);

DROP POLICY IF EXISTS conversations_delete_policy ON conversations;
CREATE POLICY conversations_delete_policy ON conversations FOR DELETE USING (
  false
);

-- messages: participants read; sender writes; receiver marks read; sender unsends
DROP POLICY IF EXISTS messages_select_policy ON messages;
CREATE POLICY messages_select_policy ON messages FOR SELECT USING (
  sender_id = (auth.jwt()->>'sub') OR receiver_id = (auth.jwt()->>'sub')
);

DROP POLICY IF EXISTS messages_insert_policy ON messages;
CREATE POLICY messages_insert_policy ON messages FOR INSERT WITH CHECK (
  sender_id = (auth.jwt()->>'sub') AND receiver_id <> (auth.jwt()->>'sub')
);

-- Mark-as-read: only the RECEIVER may flip is_read/read_at on their copy.
-- (Postgres RLS expressions cannot reference OLD/NEW — the check is applied
--  to the resulting row, so is_read must be true.)
DROP POLICY IF EXISTS messages_update_policy ON messages;
CREATE POLICY messages_update_policy ON messages FOR UPDATE USING (
  receiver_id = (auth.jwt()->>'sub')
) WITH CHECK (
  receiver_id = (auth.jwt()->>'sub') AND is_read = true
);

-- Unsend: the sender may delete their own message
DROP POLICY IF EXISTS messages_delete_policy ON messages;
CREATE POLICY messages_delete_policy ON messages FOR DELETE USING (
  sender_id = (auth.jwt()->>'sub')
);

-- ============================================================
-- Privileges — tables created in the SQL Editor keep the default
-- privileges only, so the server-side service_role client needs
-- explicit grants (it bypasses RLS but still needs table privileges).
-- ============================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;

-- PostgREST caches privileges — refresh its schema cache after GRANTs.
NOTIFY pgrst, 'reload schema';

-- ============================================================
-- Realtime publication (postgres_changes)
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE conversations;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
