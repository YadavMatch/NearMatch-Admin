-- NearMatch Admin Portal — Phase 1 tables (0017)
-- Safe to run once or multiple times (idempotent).
-- Apply in Supabase SQL Editor when ready to enable live 1-click Remote Config,
-- INR subscription revenue history, Errors & Warnings Center, and Super Security Agent.

begin;

-- ---------------------------------------------------------------- app_config
-- Single-row live configuration readable by the mobile app (anon/authenticated)
-- and writable ONLY by service_role (from NearMatch-Admin server routes).

create table if not exists public.app_config (
  id                     int primary key default 1 check (id = 1),
  welcome_headline       text not null default 'NearMatch',
  welcome_tagline        text not null default 'Warm connections. Real people. Real intentions.',
  announcement_banner    text not null default '',
  announcement_active    boolean not null default false,
  daily_like_cap         int not null default 6 check (daily_like_cap between 1 and 100),
  maintenance_mode       boolean not null default false,
  maintenance_message    text not null default '',
  min_supported_version  text not null default '1.0.0',
  updated_by             text not null default 'getsupport@nearmatch.in',
  updated_at             timestamptz not null default now()
);

insert into public.app_config (id)
values (1)
on conflict (id) do nothing;

alter table public.app_config enable row level security;

drop policy if exists app_config_public_read on public.app_config;
create policy app_config_public_read
  on public.app_config
  for select
  to anon, authenticated
  using (true);

-- -------------------------------------------------------- app_config_history
-- Immutable audit log of every 1-click portal change (service_role only).

create table if not exists public.app_config_history (
  id              uuid primary key default gen_random_uuid(),
  change_summary  text not null,
  previous_config jsonb not null,
  next_config     jsonb not null,
  published_by    text not null,
  published_at    timestamptz not null default now()
);

create index if not exists app_config_history_published_idx
  on public.app_config_history (published_at desc);

alter table public.app_config_history enable row level security;

-- ------------------------------------------------------- subscription_events
-- Detailed subscription lifecycle & INR revenue ledger populated by StoreKit /
-- RevenueCat webhooks (service_role only).

create table if not exists public.subscription_events (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  event_type      text not null check (event_type in ('started', 'renewed', 'cancelled', 'expired', 'refunded')),
  plan_id         text not null,
  amount_inr      numeric(10, 2) not null default 0,
  started_at      timestamptz not null,
  expires_at      timestamptz,
  store           text not null default 'apple',
  transaction_id  text,
  created_at      timestamptz not null default now()
);

create index if not exists subscription_events_created_idx
  on public.subscription_events (created_at desc);
create index if not exists subscription_events_user_idx
  on public.subscription_events (user_id, created_at desc);

alter table public.subscription_events enable row level security;

-- ------------------------------------------------------------- system_events
-- Centralized Errors & Warnings Center log (mobile app, portal, backend, EAS).

create table if not exists public.system_events (
  id           uuid primary key default gen_random_uuid(),
  severity     text not null check (severity in ('error', 'warning', 'info')),
  source       text not null check (source in ('mobile', 'admin', 'supabase', 'appstore', 'eas', 'security')),
  title        text not null,
  details      text not null default '',
  resolved     boolean not null default false,
  resolved_by  text,
  resolved_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists system_events_open_idx
  on public.system_events (resolved, severity, created_at desc);

alter table public.system_events enable row level security;

-- ----------------------------------------------------------- security_audits
-- Persistent history of Super Security Agent scans (service_role only).

create table if not exists public.security_audits (
  id              uuid primary key default gen_random_uuid(),
  score           int not null check (score between 0 and 100),
  passed_count    int not null default 0,
  warning_count   int not null default 0,
  critical_count  int not null default 0,
  checks          jsonb not null default '[]'::jsonb,
  triggered_by    text not null,
  created_at      timestamptz not null default now()
);

create index if not exists security_audits_created_idx
  on public.security_audits (created_at desc);

alter table public.security_audits enable row level security;

-- -------------------------------------------------- admin_security_inventory
-- Service-role-only RPC giving the Super Security Agent live Postgres posture.

create or replace function public.admin_security_inventory()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'tables_total', (
      select count(*) from pg_tables where schemaname = 'public'
    ),
    'tables_without_rls', coalesce((
      select jsonb_agg(tablename order by tablename)
      from pg_tables
      where schemaname = 'public' and rowsecurity = false
    ), '[]'::jsonb),
    'anon_can_execute_is_blocked', (
      select has_function_privilege('anon', 'public.is_blocked(uuid, uuid)', 'EXECUTE')
    ),
    'public_buckets', coalesce((
      select jsonb_agg(id order by id)
      from storage.buckets
      where public = true
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.admin_security_inventory() from public, anon, authenticated;
grant execute on function public.admin_security_inventory() to service_role;

commit;
