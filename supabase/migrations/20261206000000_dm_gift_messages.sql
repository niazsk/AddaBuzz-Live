-- ============================================================
-- AddaBuzz Live — DM gift announcements (Supabase)
-- Run this file in: Supabase Dashboard → SQL Editor
--
-- Why:
--   DM threads live in Supabase (conversations.id is a UUID). A gift sent from
--   the Messages screen now settles its wallet movement in Firestore and posts
--   its chat notice through POST /api/dm/conversations/:id/messages with
--   message_type = 'gift'. These columns carry the gift metadata so the
--   message can be rendered as the gift card instead of a plain text bubble.
--
-- Notes:
--   • All columns are nullable and additive — existing rows are untouched.
--   • The API degrades gracefully: if these columns are missing, the gift is
--     still stored as a gift-type message with its text.
-- ============================================================

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_id TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_name TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_currency TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_amount INTEGER;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_recipient_uid TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_recipient_name TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS gift_recipient_diamonds INTEGER;

-- Currency guard (idempotent: only added when it is missing).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'messages_gift_currency_check'
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_gift_currency_check
      CHECK (gift_currency IS NULL OR gift_currency IN ('COIN', 'DIAMOND'));
  END IF;
END $$;

-- PostgREST caches the schema — refresh it so the new columns are usable.
NOTIFY pgrst, 'reload schema';
