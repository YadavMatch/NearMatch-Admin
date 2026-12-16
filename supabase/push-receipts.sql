begin;
create table if not exists public.push_receipts (
 ticket text primary key, batch uuid not null, queued_at timestamptz not null default now(),
 result text, checked_at timestamptz
);
alter table public.push_receipts enable row level security;
revoke all on public.push_receipts from public,anon,authenticated,service_role;
grant select,insert,update(result,checked_at) on public.push_receipts to service_role;
create or replace function public.check_push_receipts() returns void language plpgsql set search_path='' as $$
declare stamp text:=floor(extract(epoch from now()))::bigint::text; signing text;
begin
 delete from public.push_receipts where queued_at<now()-interval '30 days';
 update public.push_receipts set result='unconfirmed',checked_at=now() where result is null and queued_at<now()-interval '23 hours';
 if exists(select from public.push_receipts where (result is distinct from 'ok') and queued_at<now()-interval '30 minutes' and queued_at>now()-interval '1 day')
 or exists(select from public.push_receipts where result is not null and result<>'ok' and queued_at>now()-interval '1 day') then
 if not exists(select from public.system_events where title='Push receipt requires review' and not resolved) then
 insert into public.system_events(severity,source,title,details) values('warning','mobile','Push receipt requires review','Provider error or receipt delayed over 30 minutes. Check push_receipts.');
 end if;
 end if;
 if not exists(select from public.push_receipts where result is null) then return; end if;
 select decrypted_secret into strict signing from vault.decrypted_secrets where name='nm_growth_automation_v1';
 perform net.http_post(url:='https://nearmatch-admin.vercel.app/api/push/receipts',body:='{}'::jsonb,timeout_milliseconds:=25000,
 headers:=jsonb_build_object('Content-Type','application/json','x-job-time',stamp,'x-job-signature',encode(extensions.hmac('receipts:'||stamp,signing,'sha256'),'hex')));
end $$;
revoke all on function public.check_push_receipts() from public,anon,authenticated,service_role;
select cron.schedule('nearmatch_push_receipts','*/5 * * * *','select public.check_push_receipts()');
notify pgrst,'reload schema';
commit;
