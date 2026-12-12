-- ============================================================
-- AddaBuzz Live — User directory (Supabase)
-- Run this whole file in: Supabase Dashboard → SQL Editor
--
-- Design notes:
--   • Firebase Auth stays the login system. The Firebase UID is the
--     primary key here (text, NOT uuid) — same convention as the DM
--     tables (see 20261204000000_init_dm.sql).
--   • Firestore remains the write source of truth for profiles (so
--     Firestore rules, wallets and older app builds keep working).
--     This table is the server-side read model used for unlimited
--     platform-ID / username lookup and paginated search.
--   • Only the Express API touches this table with the service_role
--     key. RLS is enabled with NO policies, so anon/authenticated
--     clients can never read or write it directly.
--   • A BEFORE INSERT trigger enforces the hard 3,000-user limit
--     (`app_limits.user_limit`). Raising the cap later is one row.
-- ============================================================

create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- App-wide limits
-- ------------------------------------------------------------
create table if not exists public.app_limits (
  key text primary key,
  value bigint not null check (value >= 0),
  updated_at timestamptz not null default now()
);

insert into public.app_limits (key, value)
values ('user_limit', 3000)
on conflict (key) do nothing;

-- ------------------------------------------------------------
-- Public profile (mirror of Firestore users/{uid})
-- ------------------------------------------------------------
create table if not exists public.users (
  uid text primary key check (char_length(uid) between 1 and 128),
  platform_id text not null unique,
  username text not null unique,
  display_name text not null default '',
  bio text not null default '',
  country text not null default '',
  gender text not null default 'Prefer not to say'
    check (gender in ('Male', 'Female', 'Prefer not to say')),
  account_type text not null default 'USER'
    check (account_type in ('USER', 'AGENT', 'SP', 'BD Agent')),
  avatar_color text not null default '#6366F1',
  cover_gradient text not null default '',
  avatar_url text,
  cover_url text,
  followers_count integer not null default 0 check (followers_count >= 0),
  following_count integer not null default 0 check (following_count >= 0),
  visitors_count integer not null default 0 check (visitors_count >= 0),
  is_online boolean not null default false,
  show_presence boolean not null default true,
  last_active_label text not null default 'Active',
  is_new_creator boolean not null default false,
  is_suspended boolean not null default false,
  is_host boolean not null default false,
  super_agent_uid text,
  host_agency_uid text,
  frame_id text,
  name_frame_id text,
  owned_frame_ids text[] not null default '{}',
  owned_name_frame_ids text[] not null default '{}',
  -- Firestore updateTime of the mirrored document. Lets the sync skip
  -- stale writes without comparing every column.
  firestore_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

-- Directory queries
create index if not exists idx_users_account_type
  on public.users (account_type) where is_suspended = false;
create index if not exists idx_users_super_agent
  on public.users (super_agent_uid);
create index if not exists idx_users_host_agency
  on public.users (host_agency_uid);
create index if not exists idx_users_created_at
  on public.users (created_at desc);
create index if not exists idx_users_display_name_trgm
  on public.users using gin (display_name gin_trgm_ops);
create index if not exists idx_users_username_trgm
  on public.users using gin (username gin_trgm_ops);
create index if not exists idx_users_platform_id_trgm
  on public.users using gin (platform_id gin_trgm_ops);

-- ------------------------------------------------------------
-- Private data (email) — never exposed to clients
-- ------------------------------------------------------------
create table if not exists public.user_private (
  uid text primary key references public.users(uid) on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- User settings (language + notification prefs)
-- ------------------------------------------------------------
create table if not exists public.user_settings (
  uid text primary key references public.users(uid) on delete cascade,
  language text not null default 'en',
  notifications jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Hard user cap
-- ------------------------------------------------------------
create or replace function public.enforce_user_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lim bigint;
  cnt bigint;
begin
  -- Bootstrap/agency roles are allowed through even at the cap so an
  -- operator can always create a new SP / BD Agent.
  if new.account_type in ('SP', 'BD Agent') then
    return new;
  end if;

  -- Serialise concurrent signups so two requests cannot both take the
  -- last slot.
  perform pg_advisory_xact_lock(918273645);

  select value into lim from public.app_limits where key = 'user_limit';
  if lim is null then
    return new;
  end if;

  select count(*) into cnt from public.users;
  if cnt >= lim then
    raise exception 'USER_LIMIT_REACHED: maximum % users allowed', lim
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_user_limit on public.users;
create trigger trg_enforce_user_limit
  before insert on public.users
  for each row execute function public.enforce_user_limit();

-- ------------------------------------------------------------
-- RLS — server-only access
-- ------------------------------------------------------------
alter table public.users enable row level security;
alter table public.user_private enable row level security;
alter table public.user_settings enable row level security;
alter table public.app_limits enable row level security;

-- Supabase grants public schema tables to anon/authenticated by default.
-- Revoke everything: the Express API uses service_role, which bypasses RLS
-- but still needs explicit table privileges.
revoke all on public.users from anon, authenticated;
revoke all on public.user_private from anon, authenticated;
revoke all on public.user_settings from anon, authenticated;
revoke all on public.app_limits from anon, authenticated;

grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.user_private to service_role;
grant select, insert, update, delete on public.user_settings to service_role;
grant select, insert, update on public.app_limits to service_role;
grant usage on schema public to service_role;

-- PostgREST caches privileges/columns — refresh its schema cache.
notify pgrst, 'reload schema';
