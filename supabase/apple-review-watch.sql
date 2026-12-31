create table public.apple_review_watch(
 version text primary key check(version='1.3.0'),
 snapshot jsonb, checked_at timestamptz, requested_at timestamptz, request_id bigint,
 started_at timestamptz not null default now()
);
alter table public.apple_review_watch enable row level security;
revoke all on public.apple_review_watch from public,anon,authenticated,service_role;
insert into public.apple_review_watch(version) values('1.3.0');

create function public.record_apple_review(review_state text, release_mode text, build_number text, processing text)
returns void language plpgsql security definer set search_path='' as $$
declare prior jsonb; current_status jsonb:=jsonb_build_object('state',review_state,'release',release_mode,'build',build_number,'processing',processing);
problem boolean:=review_state not in ('WAITING_FOR_REVIEW','IN_REVIEW','PENDING_DEVELOPER_RELEASE','READY_FOR_SALE','READY_FOR_DISTRIBUTION','PROCESSING_FOR_DISTRIBUTION','PENDING_APPLE_RELEASE') or processing<>'VALID' or release_mode<>'MANUAL';
begin
 select snapshot into strict prior from public.apple_review_watch where version='1.3.0' for update;
 update public.apple_review_watch set snapshot=current_status,checked_at=now() where version='1.3.0';
 update public.system_events set resolved=true,resolved_at=now(),resolved_by='apple-monitor'
 where source='appstore' and title='Apple 1.3.0 monitor delayed' and not resolved;
 if prior is distinct from current_status then
  update public.system_events set resolved=true,resolved_at=now(),resolved_by='apple-monitor'
  where source='appstore' and title like 'Apple 1.3.0 review · %' and not resolved;
  insert into public.system_events(severity,source,title,details)
  values(case when problem then 'warning' else 'info' end,'appstore','Apple 1.3.0 review · '||review_state,
  'Build '||build_number||' · '||processing||' · release '||release_mode);
 end if;
end $$;
revoke all on function public.record_apple_review(text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_apple_review(text,text,text,text) to service_role;

create function public.poll_apple_review() returns void language plpgsql set search_path='' as $$
declare w public.apple_review_watch; stamp text:=floor(extract(epoch from now()))::bigint::text; signing text; req bigint;
begin
 select * into strict w from public.apple_review_watch where version='1.3.0' for update;
 if coalesce(w.checked_at,w.started_at)<now()-interval '29 minutes' and not exists(
 select from public.system_events where source='appstore' and title='Apple 1.3.0 monitor delayed' and not resolved) then
 insert into public.system_events(severity,source,title,details) values('warning','appstore','Apple 1.3.0 monitor delayed','No successful Apple check in 30 minutes. Check signing, Vercel and Apple access.');
 end if;
 if w.requested_at>now()-interval '4 minutes' or
 (w.checked_at>=w.requested_at and w.requested_at>now()-interval '14 minutes') then return; end if;
 select decrypted_secret into signing from vault.decrypted_secrets where name='nm_growth_automation_v1';
 if signing is null then return; end if;
 req:=net.http_post(url:='https://nearmatch-admin.vercel.app/api/monitor/apple',body:='{}'::jsonb,timeout_milliseconds:=25000,
 headers:=jsonb_build_object('Content-Type','application/json','x-job-time',stamp,'x-job-signature',encode(extensions.hmac('apple-review-130:'||stamp,signing,'sha256'),'hex')));
 update public.apple_review_watch set requested_at=now(),request_id=req where version='1.3.0';
end $$;
revoke all on function public.poll_apple_review() from public,anon,authenticated,service_role;
select cron.schedule('nearmatch_apple_review_130','*/5 * * * *','select public.poll_apple_review()');
notify pgrst,'reload schema';
select public.poll_apple_review();
