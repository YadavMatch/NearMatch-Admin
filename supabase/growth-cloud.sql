begin;
create table if not exists public.growth_drafts(
 day date primary key, title text not null, summary text not null, ideas jsonb not null check(jsonb_typeof(ideas)='array' and jsonb_array_length(ideas) between 1 and 3),
 method text not null check(method in ('ai','fallback')), evidence_count int not null, prepared_at timestamptz not null default now(), published_at timestamptz, diagnostic text
);
alter table public.growth_drafts enable row level security;
revoke all on public.growth_drafts from public,anon,authenticated,service_role;
grant select,insert on public.growth_drafts to service_role;
grant update(title,summary,ideas,method,evidence_count,prepared_at,diagnostic) on public.growth_drafts to service_role;
alter table public.growth_briefs add column if not exists method text;
create or replace function public.request_growth_brief() returns bigint language plpgsql set search_path='' as $$
declare stamp text:=floor(extract(epoch from now()))::bigint::text; key_value text; today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
 if exists(select 1 from public.growth_drafts where day=today and (method='ai' or published_at is not null)) then return null; end if;
 select decrypted_secret into strict key_value from vault.decrypted_secrets where name='nm_growth_automation_v1';
 return net.http_post(url:='https://nearmatch-admin.vercel.app/api/growth/prepare',
 headers:=jsonb_build_object('x-job-time',stamp,'x-job-signature',encode(extensions.hmac('growth:'||today::text||':'||stamp,key_value,'sha256'),'hex'),'Content-Type','application/json'),
 body:=jsonb_build_object('date',today),timeout_milliseconds:=60000);
end $$;
revoke all on function public.request_growth_brief() from public,anon,authenticated,service_role;
create or replace function public.publish_growth_brief() returns text language plpgsql set search_path='' as $$
declare local_clock timestamp:=now() at time zone 'Asia/Kolkata'; d public.growth_drafts;
begin
 if local_clock::time < time '09:00' then return 'waiting'; end if;
 select * into d from public.growth_drafts where day=local_clock::date for update;
 if not found then
  if not exists(select from public.system_events where title='Growth report delayed' and not resolved) then
   insert into public.system_events(severity,source,title,details) values('warning','admin','Growth report delayed','Cloud preparation has not completed. Retrying automatically.');
  end if;
  perform public.request_growth_brief();
  return 'retry';
 end if;
 if d.published_at is not null then return 'already published'; end if;
 insert into public.growth_briefs(report_date,title,summary,ideas,method)
 values(d.day,d.title,d.summary,d.ideas,d.method)
 on conflict(report_date) do update set title=excluded.title,summary=excluded.summary,ideas=case when growth_briefs.method is null then excluded.ideas||growth_briefs.ideas else excluded.ideas end,method=excluded.method,created_at=now();
 update public.growth_drafts set published_at=now() where day=d.day;
 update public.system_events set resolved=true,resolved_at=now(),resolved_by='growth-monitor' where title='Growth report delayed' and not resolved;
 return 'published';
end $$;
revoke all on function public.publish_growth_brief() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
