-- ============================================================
-- AddaBuzz Live — Fruit Manor board & bets (Supabase)
-- Run this whole file in: Supabase Dashboard → SQL Editor
--
-- Security model:
--   • NO `FOR ALL USING (true)` — no permissive policy anywhere.
--   • anon/authenticated get NO table privilege and a RESTRICTIVE deny.
--   • Every mutation goes through a SECURITY DEFINER RPC callable only by
--     service_role (the Express API verifies the Firebase ID token first).
--   • The board row is locked with FOR UPDATE and writes use a round/phase CAS.
-- ============================================================

-- ── tables ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.fruit_manor_boards (
  game_type          TEXT PRIMARY KEY DEFAULT 'fruit_manor'
                     CHECK (game_type = 'fruit_manor'),
  round_id           TEXT NOT NULL CHECK (length(round_id) BETWEEN 1 AND 64),
  seq                BIGINT NOT NULL CHECK (seq > 0),
  config_version     TEXT NOT NULL,
  phase              TEXT NOT NULL CHECK (phase IN
                       ('SCHEDULED','OPEN','LOCKED','DRAWN','SETTLING','SETTLED','VOIDED')),
  phase_ends_at      BIGINT NOT NULL,
  result_fruit_id    TEXT NULL,
  recent_results     JSONB NOT NULL DEFAULT '[]'::jsonb,
  leader_uid         TEXT NOT NULL DEFAULT '',
  leader_lease_until BIGINT NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fruit_manor_bets (
  bet_id           TEXT PRIMARY KEY
                   CHECK (bet_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  round_id         TEXT NOT NULL CHECK (length(round_id) BETWEEN 1 AND 64),
  uid              TEXT NOT NULL CHECK (length(uid) BETWEEN 1 AND 128),
  username         TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 64),
  fruit_id         TEXT NOT NULL CHECK (length(fruit_id) BETWEEN 1 AND 32),
  stake            BIGINT NOT NULL CHECK (stake BETWEEN 10 AND 5000000),
  multiplier       INT NOT NULL CHECK (multiplier BETWEEN 1 AND 100),
  status           TEXT NOT NULL CHECK (status IN
                     ('PENDING','ACCEPTED','WON','LOST','REFUNDED','VOIDED')),
  payout           BIGINT NOT NULL DEFAULT 0
                   CHECK (payout >= 0 AND payout <= 1900000),
  debit_ref        TEXT NOT NULL DEFAULT '' CHECK (length(debit_ref) <= 128),
  credit_ref       TEXT NULL CHECK (length(credit_ref) <= 128),
  idempotency_key  TEXT NOT NULL UNIQUE
                   CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at       TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_fm_bets_round_created
  ON public.fruit_manor_bets (round_id, created_at);
CREATE INDEX IF NOT EXISTS idx_fm_bets_uid_round
  ON public.fruit_manor_bets (uid, round_id);

-- ── strict RLS: browser roles are denied everything ─────────

ALTER TABLE public.fruit_manor_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fruit_manor_bets   ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fruit_manor_boards FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.fruit_manor_bets   FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS fm_boards_deny_browser ON public.fruit_manor_boards;
CREATE POLICY fm_boards_deny_browser ON public.fruit_manor_boards
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS fm_bets_deny_browser ON public.fruit_manor_bets;
CREATE POLICY fm_bets_deny_browser ON public.fruit_manor_bets
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

-- service_role bypasses RLS but still needs explicit table privileges
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.fruit_manor_boards, public.fruit_manor_bets TO service_role;

-- ── RPCs: all mutations go through here (server-only) ───────
-- SECURITY DEFINER + pinned search_path + row lock on the singleton board.
-- Caller identity is supplied by the verified Express server.

CREATE OR REPLACE FUNCTION public.fm_ensure_board(
  p_round_id TEXT, p_seq BIGINT, p_config_version TEXT, p_phase_ends_at BIGINT)
RETURNS public.fruit_manor_boards
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.fruit_manor_boards;
BEGIN
  SELECT * INTO v FROM public.fruit_manor_boards
   WHERE game_type = 'fruit_manor' FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.fruit_manor_boards
      (game_type, round_id, seq, config_version, phase, phase_ends_at,
       leader_uid, leader_lease_until)
    VALUES ('fruit_manor', p_round_id, p_seq, p_config_version,
            'SCHEDULED', p_phase_ends_at, 'system', 0)
    RETURNING * INTO v;
  END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public.fm_claim_leadership(
  p_uid TEXT, p_lease_ms BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v public.fruit_manor_boards;
  now_ms BIGINT := (extract(epoch FROM clock_timestamp()) * 1000)::BIGINT;
BEGIN
  SELECT * INTO v FROM public.fruit_manor_boards
   WHERE game_type = 'fruit_manor' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v.leader_uid <> p_uid AND v.leader_lease_until > now_ms THEN
    RETURN false;
  END IF;
  UPDATE public.fruit_manor_boards
     SET leader_uid = p_uid,
         leader_lease_until = now_ms + p_lease_ms,
         updated_at = now()
   WHERE game_type = 'fruit_manor';
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.fm_advance_board(
  p_uid TEXT, p_expected_round_id TEXT, p_expected_phase TEXT, p_patch JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.fruit_manor_boards;
BEGIN
  SELECT * INTO v FROM public.fruit_manor_boards
   WHERE game_type = 'fruit_manor' FOR UPDATE;
  IF NOT FOUND OR v.leader_uid <> p_uid
     OR v.round_id <> p_expected_round_id OR v.phase <> p_expected_phase THEN
    RETURN false;                       -- CAS: stale/foreign writes rejected
  END IF;
  UPDATE public.fruit_manor_boards SET
    round_id        = COALESCE(p_patch->>'roundId', v.round_id),
    seq             = COALESCE((p_patch->>'seq')::BIGINT, v.seq),
    phase           = COALESCE(p_patch->>'phase', v.phase),
    phase_ends_at   = COALESCE((p_patch->>'phaseEndsAt')::BIGINT, v.phase_ends_at),
    result_fruit_id = CASE WHEN p_patch ? 'resultFruitId'
                           THEN p_patch->>'resultFruitId' ELSE v.result_fruit_id END,
    recent_results  = COALESCE(p_patch->'recentResults', v.recent_results),
    updated_at      = now()
  WHERE game_type = 'fruit_manor';
  RETURN true;
END $$;

-- PENDING → (client debits the Firebase wallet) → ACCEPTED, or → VOIDED.
CREATE OR REPLACE FUNCTION public.fm_create_bet_intent(
  p_bet_id TEXT, p_uid TEXT, p_username TEXT, p_fruit_id TEXT,
  p_stake BIGINT, p_multiplier INT, p_idempotency_key TEXT)
RETURNS public.fruit_manor_bets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v public.fruit_manor_boards; b public.fruit_manor_bets;
BEGIN
  SELECT * INTO v FROM public.fruit_manor_boards
   WHERE game_type = 'fruit_manor' FOR UPDATE;
  IF NOT FOUND OR v.phase <> 'OPEN' THEN
    RAISE EXCEPTION 'Betting is closed for this round.';
  END IF;
  SELECT * INTO b FROM public.fruit_manor_bets
   WHERE idempotency_key = p_idempotency_key;      -- replay = no double debit
  IF FOUND THEN RETURN b; END IF;
  INSERT INTO public.fruit_manor_bets
    (bet_id, round_id, uid, username, fruit_id, stake, multiplier,
     status, payout, debit_ref, idempotency_key)
  VALUES (p_bet_id, v.round_id, p_uid, p_username, p_fruit_id,
          p_stake, p_multiplier, 'PENDING', 0, '', p_idempotency_key)
  RETURNING * INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.fm_confirm_bet(
  p_bet_id TEXT, p_debit_ref TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.fruit_manor_bets
     SET status = 'ACCEPTED', debit_ref = p_debit_ref
   WHERE bet_id = p_bet_id AND status = 'PENDING';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.fm_void_bet(p_bet_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.fruit_manor_bets SET status = 'VOIDED'
   WHERE bet_id = p_bet_id AND status = 'PENDING';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.fm_refund_bet(p_bet_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.fruit_manor_bets
     SET status = 'REFUNDED', payout = stake, settled_at = now()
   WHERE bet_id = p_bet_id AND status = 'ACCEPTED';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.fm_resolve_bets(
  p_round_id TEXT, p_result_fruit_id TEXT, p_voided BOOLEAN)
RETURNS TABLE (bet_id TEXT, uid TEXT, payout BIGINT, status TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.fruit_manor_boards;
BEGIN
  SELECT * INTO v FROM public.fruit_manor_boards
   WHERE game_type = 'fruit_manor' FOR UPDATE;
  IF NOT FOUND OR v.round_id <> p_round_id THEN RETURN; END IF;

  RETURN QUERY
  WITH updated AS (
    UPDATE public.fruit_manor_bets b
       SET status = CASE
                      WHEN p_voided THEN 'REFUNDED'
                      WHEN b.fruit_id = p_result_fruit_id THEN 'WON'
                      ELSE 'LOST' END,
           payout = CASE
                      WHEN p_voided THEN b.stake
                      WHEN b.fruit_id = p_result_fruit_id
                        THEN b.stake * b.multiplier
                      ELSE 0 END,
           settled_at = now()
     WHERE b.round_id = p_round_id
       AND b.status = 'ACCEPTED'
    RETURNING b.bet_id, b.uid, b.payout, b.status
  )
  SELECT * FROM updated;
END $$;

CREATE OR REPLACE FUNCTION public.fm_mark_credit(
  p_bet_id TEXT, p_credit_ref TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.fruit_manor_bets SET credit_ref = p_credit_ref
   WHERE bet_id = p_bet_id AND status IN ('WON','REFUNDED');
  RETURN FOUND;
END $$;

-- lock down RPC execution: service_role only
REVOKE ALL ON FUNCTION
  public.fm_ensure_board(TEXT,BIGINT,TEXT,BIGINT),
  public.fm_claim_leadership(TEXT,BIGINT),
  public.fm_advance_board(TEXT,TEXT,TEXT,JSONB),
  public.fm_create_bet_intent(TEXT,TEXT,TEXT,TEXT,BIGINT,INT,TEXT),
  public.fm_confirm_bet(TEXT,TEXT),
  public.fm_void_bet(TEXT),
  public.fm_refund_bet(TEXT),
  public.fm_resolve_bets(TEXT,TEXT,BOOLEAN),
  public.fm_mark_credit(TEXT,TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.fm_ensure_board(TEXT,BIGINT,TEXT,BIGINT),
  public.fm_claim_leadership(TEXT,BIGINT),
  public.fm_advance_board(TEXT,TEXT,TEXT,JSONB),
  public.fm_create_bet_intent(TEXT,TEXT,TEXT,TEXT,BIGINT,INT,TEXT),
  public.fm_confirm_bet(TEXT,TEXT),
  public.fm_void_bet(TEXT),
  public.fm_refund_bet(TEXT),
  public.fm_resolve_bets(TEXT,TEXT,BOOLEAN),
  public.fm_mark_credit(TEXT,TEXT)
  TO service_role;

-- ── realtime + schema cache ─────────────────────────────────

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.fruit_manor_boards;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.fruit_manor_bets;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

NOTIFY pgrst, 'reload schema';
