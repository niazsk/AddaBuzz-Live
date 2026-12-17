-- ============================================================
-- AddaBuzz Live — Golden Flower board & bets (Supabase)
-- Run this whole file in: Supabase Dashboard → SQL Editor
--
-- Security model (same as Fruit Manor):
--   • NO `FOR ALL USING (true)` — no permissive policy anywhere.
--   • anon/authenticated get NO table privilege and a RESTRICTIVE deny.
--   • Every mutation goes through a SECURITY DEFINER RPC callable only by
--     service_role (the Express API verifies the Firebase ID token first).
--   • The board row is locked with FOR UPDATE and writes use a round/phase CAS.
-- ============================================================

-- ── tables ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.golden_flower_boards (
  game_type          TEXT PRIMARY KEY DEFAULT 'golden_flower'
                     CHECK (game_type = 'golden_flower'),
  round_id           TEXT NOT NULL CHECK (round_id ~ '^GF-[0-9]{1,9}$'),
  seq                BIGINT NOT NULL CHECK (seq > 0),
  config_version     TEXT NOT NULL,
  phase              TEXT NOT NULL CHECK (phase IN
                       ('OPEN','LOCKED','DRAWN','SETTLED','VOIDED')),
  phase_ends_at      BIGINT NOT NULL,
  seat_cards         JSONB NULL,
  seat_cats          JSONB NULL,
  winner_seat        SMALLINT NULL CHECK (winner_seat IS NULL OR winner_seat BETWEEN 0 AND 2),
  recent_results     JSONB NOT NULL DEFAULT '[]'::jsonb,
  leader_uid         TEXT NOT NULL DEFAULT '',
  leader_lease_until BIGINT NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.golden_flower_bets (
  bet_id           TEXT PRIMARY KEY
                   CHECK (bet_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  round_id         TEXT NOT NULL CHECK (round_id ~ '^GF-[0-9]{1,9}$'),
  uid              TEXT NOT NULL CHECK (length(uid) BETWEEN 1 AND 128),
  username         TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 32),
  seat             SMALLINT NOT NULL CHECK (seat BETWEEN 0 AND 2),
  stake            BIGINT NOT NULL CHECK (stake IN (10, 100, 1000, 5000, 50000)),
  status           TEXT NOT NULL CHECK (status IN
                     ('PENDING','ACCEPTED','WON','LOST','REFUNDED','VOIDED')),
  payout           BIGINT NOT NULL DEFAULT 0
                   CHECK (payout >= 0 AND payout <= 149000),
  debit_ref        TEXT NOT NULL DEFAULT '' CHECK (length(debit_ref) <= 128),
  credit_ref       TEXT NULL CHECK (length(credit_ref) <= 128),
  idempotency_key  TEXT NOT NULL UNIQUE
                   CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at       TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.golden_flower_config (
  id           TEXT PRIMARY KEY DEFAULT 'config' CHECK (id = 'config'),
  enabled      BOOLEAN NOT NULL DEFAULT true,
  open_ms      INT NOT NULL DEFAULT 20000 CHECK (open_ms BETWEEN 3000 AND 120000),
  updated_by   TEXT NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.golden_flower_config (id, enabled, open_ms)
VALUES ('config', true, 20000)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_gf_bets_round_created
  ON public.golden_flower_bets (round_id, created_at);
CREATE INDEX IF NOT EXISTS idx_gf_bets_uid_round
  ON public.golden_flower_bets (uid, round_id);

-- ── card validator (used by the advance RPC) ────────────────

CREATE OR REPLACE FUNCTION public.gf_valid_seat_cards(cards JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE s TEXT; c JSONB;
BEGIN
  IF cards IS NULL THEN RETURN true; END IF;
  IF jsonb_typeof(cards) = 'null' THEN RETURN true; END IF;   -- JSON null = cleared
  IF jsonb_typeof(cards) <> 'object' THEN RETURN false; END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(cards) k) <> 3 THEN RETURN false; END IF;
  FOREACH s IN ARRAY ARRAY['0','1','2'] LOOP
    IF NOT (cards ? s) THEN RETURN false; END IF;
    IF jsonb_typeof(cards -> s) <> 'array' THEN RETURN false; END IF;
    IF jsonb_array_length(cards -> s) <> 3 THEN RETURN false; END IF;
    FOR c IN SELECT * FROM jsonb_array_elements(cards -> s) LOOP
      IF c->>'id' IS NULL OR length(c->>'id') = 0 OR length(c->>'id') > 8 THEN RETURN false; END IF;
      IF NOT (c->>'suit' IN ('S','H','D','C')) THEN RETURN false; END IF;
      IF c->>'rank' IS NULL THEN RETURN false; END IF;
      BEGIN
        IF (c->>'rank')::INT NOT BETWEEN 1 AND 13 THEN RETURN false; END IF;
      EXCEPTION WHEN OTHERS THEN RETURN false;
      END;
    END LOOP;
  END LOOP;
  RETURN true;
END $$;

-- ── strict RLS: browser roles are denied everything ─────────

ALTER TABLE public.golden_flower_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golden_flower_bets   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golden_flower_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.golden_flower_boards FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.golden_flower_bets   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.golden_flower_config FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS gf_boards_deny_browser ON public.golden_flower_boards;
CREATE POLICY gf_boards_deny_browser ON public.golden_flower_boards
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS gf_bets_deny_browser ON public.golden_flower_bets;
CREATE POLICY gf_bets_deny_browser ON public.golden_flower_bets
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS gf_config_deny_browser ON public.golden_flower_config;
CREATE POLICY gf_config_deny_browser ON public.golden_flower_config
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

-- service_role bypasses RLS but still needs explicit table privileges
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.golden_flower_boards, public.golden_flower_bets,
     public.golden_flower_config TO service_role;

-- ── RPCs: all mutations go through here (server-only) ───────

CREATE OR REPLACE FUNCTION public.gf_ensure_board(
  p_round_id TEXT, p_seq BIGINT, p_config_version TEXT, p_phase_ends_at BIGINT)
RETURNS public.golden_flower_boards
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.golden_flower_boards;
BEGIN
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.golden_flower_boards
      (game_type, round_id, seq, config_version, phase, phase_ends_at,
       leader_uid, leader_lease_until)
    VALUES ('golden_flower', p_round_id, p_seq, p_config_version,
            'OPEN', p_phase_ends_at, 'system', 0)
    RETURNING * INTO v;
  END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public.gf_claim_leadership(
  p_uid TEXT, p_lease_ms BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v public.golden_flower_boards;
  now_ms BIGINT := (extract(epoch FROM clock_timestamp()) * 1000)::BIGINT;
BEGIN
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v.leader_uid <> p_uid AND v.leader_lease_until > now_ms THEN
    RETURN false;
  END IF;
  UPDATE public.golden_flower_boards
     SET leader_uid = p_uid,
         leader_lease_until = now_ms + p_lease_ms,
         updated_at = now()
   WHERE game_type = 'golden_flower';
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.gf_advance_board(
  p_uid TEXT, p_expected_round_id TEXT, p_expected_phase TEXT, p_patch JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.golden_flower_boards;
BEGIN
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND OR v.leader_uid <> p_uid
     OR v.round_id <> p_expected_round_id OR v.phase <> p_expected_phase THEN
    RETURN false;                       -- CAS: stale/foreign writes rejected
  END IF;

  IF p_patch ? 'seatCards'
     AND NOT public.gf_valid_seat_cards(p_patch -> 'seatCards') THEN
    RAISE EXCEPTION 'Invalid seat cards.';
  END IF;

  UPDATE public.golden_flower_boards SET
    round_id        = COALESCE(p_patch->>'roundId', v.round_id),
    seq             = COALESCE((p_patch->>'seq')::BIGINT, v.seq),
    phase           = COALESCE(p_patch->>'phase', v.phase),
    phase_ends_at   = COALESCE((p_patch->>'phaseEndsAt')::BIGINT, v.phase_ends_at),
    seat_cards      = CASE WHEN p_patch ? 'seatCards'
                           THEN NULLIF(p_patch -> 'seatCards', 'null'::jsonb)
                           ELSE v.seat_cards END,
    seat_cats       = CASE WHEN p_patch ? 'seatCats'
                           THEN NULLIF(p_patch -> 'seatCats', 'null'::jsonb)
                           ELSE v.seat_cats END,
    winner_seat     = CASE WHEN p_patch ? 'winnerSeat'
                           THEN (p_patch->>'winnerSeat')::SMALLINT ELSE v.winner_seat END,
    recent_results  = COALESCE(p_patch->'recentResults', v.recent_results),
    updated_at      = now()
  WHERE game_type = 'golden_flower';
  RETURN true;
END $$;

-- PENDING → (client debits the Firebase wallet) → ACCEPTED, or → VOIDED.
CREATE OR REPLACE FUNCTION public.gf_create_bet_intent(
  p_bet_id TEXT, p_uid TEXT, p_username TEXT, p_seat INT,
  p_stake BIGINT, p_idempotency_key TEXT)
RETURNS public.golden_flower_bets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v public.golden_flower_boards; b public.golden_flower_bets;
BEGIN
  IF p_seat NOT BETWEEN 0 AND 2 THEN
    RAISE EXCEPTION 'Pick seat A, B or C.';
  END IF;
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND OR v.phase <> 'OPEN' THEN
    RAISE EXCEPTION 'Betting is closed for this round.';
  END IF;
  SELECT * INTO b FROM public.golden_flower_bets
   WHERE idempotency_key = p_idempotency_key;      -- replay = no double debit
  IF FOUND THEN RETURN b; END IF;
  INSERT INTO public.golden_flower_bets
    (bet_id, round_id, uid, username, seat, stake,
     status, payout, debit_ref, idempotency_key)
  VALUES (p_bet_id, v.round_id, p_uid, p_username, p_seat, p_stake,
          'PENDING', 0, '', p_idempotency_key)
  RETURNING * INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.gf_confirm_bet(
  p_bet_id TEXT, p_debit_ref TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.golden_flower_bets
     SET status = 'ACCEPTED', debit_ref = p_debit_ref
   WHERE bet_id = p_bet_id AND status = 'PENDING';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.gf_void_bet(p_bet_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.golden_flower_bets SET status = 'VOIDED'
   WHERE bet_id = p_bet_id AND status = 'PENDING';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.gf_refund_bet(p_bet_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.golden_flower_bets
     SET status = 'REFUNDED', payout = stake, settled_at = now()
   WHERE bet_id = p_bet_id AND status = 'ACCEPTED';
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.gf_resolve_bets(
  p_round_id TEXT, p_winner_seat INT, p_voided BOOLEAN)
RETURNS TABLE (bet_id TEXT, uid TEXT, payout BIGINT, status TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.golden_flower_boards;
BEGIN
  IF p_winner_seat IS NOT NULL AND p_winner_seat NOT BETWEEN 0 AND 2 THEN
    RAISE EXCEPTION 'Invalid winner seat.';
  END IF;
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND OR v.round_id <> p_round_id THEN RETURN; END IF;

  RETURN QUERY
  WITH updated AS (
    UPDATE public.golden_flower_bets b
       SET status = CASE
                      WHEN p_voided THEN 'REFUNDED'
                      WHEN b.seat = p_winner_seat THEN 'WON'
                      ELSE 'LOST' END,
           payout = CASE
                      WHEN p_voided THEN b.stake
                      WHEN b.seat = p_winner_seat
                        THEN (b.stake * 298) / 100   -- payoutFor: floor(stake*2.98)
                      ELSE 0 END,
           settled_at = now()
     WHERE b.round_id = p_round_id
       AND b.status = 'ACCEPTED'
    RETURNING b.bet_id, b.uid, b.payout, b.status
  )
  SELECT * FROM updated;
END $$;

CREATE OR REPLACE FUNCTION public.gf_mark_credit(
  p_bet_id TEXT, p_credit_ref TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.golden_flower_bets SET credit_ref = p_credit_ref
   WHERE bet_id = p_bet_id AND status IN ('WON','REFUNDED');
  RETURN FOUND;
END $$;

-- Clear the dealt cards/winner when a round rolls over (avoids sending
-- JSON null through the advance patch, which older deployed versions of
-- gf_advance_board reject).
CREATE OR REPLACE FUNCTION public.gf_clear_cards(
  p_uid TEXT, p_expected_round_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.golden_flower_boards;
BEGIN
  SELECT * INTO v FROM public.golden_flower_boards
   WHERE game_type = 'golden_flower' FOR UPDATE;
  IF NOT FOUND OR v.leader_uid <> p_uid OR v.round_id <> p_expected_round_id THEN
    RETURN false;
  END IF;
  UPDATE public.golden_flower_boards
     SET seat_cards = NULL, seat_cats = NULL, winner_seat = NULL, updated_at = now()
   WHERE game_type = 'golden_flower';
  RETURN true;
END $$;

-- lock down RPC execution: service_role only
REVOKE ALL ON FUNCTION
  public.gf_ensure_board(TEXT,BIGINT,TEXT,BIGINT),
  public.gf_claim_leadership(TEXT,BIGINT),
  public.gf_advance_board(TEXT,TEXT,TEXT,JSONB),
  public.gf_create_bet_intent(TEXT,TEXT,TEXT,INT,BIGINT,TEXT),
  public.gf_confirm_bet(TEXT,TEXT),
  public.gf_void_bet(TEXT),
  public.gf_refund_bet(TEXT),
  public.gf_resolve_bets(TEXT,INT,BOOLEAN),
  public.gf_mark_credit(TEXT,TEXT),
  public.gf_clear_cards(TEXT,TEXT),
  public.gf_valid_seat_cards(JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.gf_ensure_board(TEXT,BIGINT,TEXT,BIGINT),
  public.gf_claim_leadership(TEXT,BIGINT),
  public.gf_advance_board(TEXT,TEXT,TEXT,JSONB),
  public.gf_create_bet_intent(TEXT,TEXT,TEXT,INT,BIGINT,TEXT),
  public.gf_confirm_bet(TEXT,TEXT),
  public.gf_void_bet(TEXT),
  public.gf_refund_bet(TEXT),
  public.gf_resolve_bets(TEXT,INT,BOOLEAN),
  public.gf_mark_credit(TEXT,TEXT),
  public.gf_clear_cards(TEXT,TEXT),
  public.gf_valid_seat_cards(JSONB)
  TO service_role;

-- ── realtime + schema cache ─────────────────────────────────

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.golden_flower_boards;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.golden_flower_bets;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

NOTIFY pgrst, 'reload schema';
