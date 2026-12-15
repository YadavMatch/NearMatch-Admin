begin;
create table if not exists public.growth_briefs (
 report_date date primary key, title text not null, summary text not null, ideas jsonb not null, created_at timestamptz default now() not null
);
create table if not exists public.growth_releases (
 app_id bigint not null, market text not null, version text not null, title text not null,
 released timestamptz not null, notes text not null, seen_at timestamptz not null default now(),
 primary key(app_id,market,version)
);
create table if not exists public.growth_scans (
 day date primary key, scanned timestamptz not null default now(), markets text[] not null, apps integer not null
);
alter table public.growth_briefs enable row level security;
alter table public.growth_releases enable row level security;
alter table public.growth_scans enable row level security;
revoke all on public.growth_briefs,public.growth_releases,public.growth_scans from public,anon,authenticated;
grant select on public.growth_briefs to service_role;
grant select,insert,update on public.growth_releases,public.growth_scans to service_role;
create or replace function public.growth_metrics()
returns jsonb language sql stable set search_path='' as $$
 with cohort as (
 select id,created_at from public.profiles where deleted_at is null and created_at>=now()-interval '35 days' and created_at<now()-interval '7 days'
 ), flags as (
 select c.id,exists(
 select 1 from public.matches m join public.messages msg on msg.match_id=m.id
 where c.id in (m.user_a,m.user_b) and msg.created_at>=c.created_at and msg.created_at<c.created_at+interval '7 days'
 and msg.sender_id in (m.user_a,m.user_b)
 group by m.id having count(distinct msg.sender_id)=2) as replied from cohort c
 )
 select jsonb_build_object('eligible',count(*),'replied',count(*) filter(where replied)) from flags
$$;
revoke all on function public.growth_metrics() from public,anon,authenticated;
grant execute on function public.growth_metrics() to service_role;
notify pgrst,'reload schema';
commit;
