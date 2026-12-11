-- NearMatch Admin Portal — Phase 1 tables (0017)
-- Safe to run once or multiple times (idempotent).
-- Apply in Supabase SQL Editor when ready to enable live 1-click Remote Config
-- and INR subscription revenue history.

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

commit;
