alter table public.subscription_renewal_reminders
 add column days_before smallint not null default 1 check(days_before in (1,3,7)),
 add column batch uuid, add column request_id bigint,
 drop constraint subscription_renewal_reminders_pkey;
alter table public.subscription_renewal_reminders add primary key(user_id,expires_at,channel,days_before);

create function public.due_premium_reminders(at_time timestamptz)
returns table(member uuid,term_end timestamptz,days_left smallint,device text)
language sql stable set search_path='' as $$
 select e.user_id,e.expires_at,d.n::smallint,t.token
 from public.entitlements e
 join public.profiles p on p.id=e.user_id and p.deleted_at is null
 join public.profiles_private pr on pr.id=p.id and pr.push_marketing_opt_in is true
 join lateral (select token from public.push_tokens where user_id=e.user_id
  and (token like 'ExponentPushToken[%' or token like 'ExpoPushToken[%')
  order by created_at desc,token limit 1)t on true
 left join lateral (select event_type,environment,created_at from public.subscription_events
  where user_id=e.user_id and (expires_at=e.expires_at or expires_at is null)
  order by created_at desc limit 1)s on true
 cross join (values(7),(3),(1)) d(n)
 where e.tier='premium' and e.expires_at>at_time
 and e.expires_at<=at_time+d.n*interval '24 hours'
 and e.expires_at>at_time+(d.n-1)*interval '24 hours'
 and (at_time at time zone 'Asia/Kolkata')::time>=time '09:00'
 and (at_time at time zone 'Asia/Kolkata')::time<time '22:30'
 and coalesce(upper(s.environment::text),'')<>'SANDBOX'
 and not coalesce(s.event_type in ('refunded','expired') and s.created_at>=e.updated_at-interval '1 minute',false)
 and not exists(select from public.subscription_renewal_reminders r where r.user_id=e.user_id
 and r.expires_at=e.expires_at and r.channel='push' and r.days_before=d.n)
$$;
revoke all on function public.due_premium_reminders(timestamptz) from public,anon,authenticated,service_role;

create or replace function public.dispatch_renewal_reminders() returns jsonb
language plpgsql security definer set search_path='' as $$
declare r record; signing text; b uuid; req bigint; queued int:=0;
 stamp text:=floor(extract(epoch from now()))::bigint::text;
begin
 for r in select * from public.due_premium_reminders(now()) limit 100 loop
  if signing is null then
   if not public.expo_push_ready() then raise exception 'Expo credential missing'; end if;
   select decrypted_secret into strict signing from vault.decrypted_secrets where name='nm_growth_automation_v1';
  end if;
  b:=gen_random_uuid();
  insert into public.subscription_renewal_reminders(user_id,expires_at,channel,days_before,batch)
   values(r.member,r.term_end,'push',r.days_left,b) on conflict do nothing;
  if not found then continue; end if;
  insert into public.expo_outbox(id,messages) values(b,jsonb_build_array(jsonb_build_object(
   'to',r.device,'sound','default','title','NearMatch Premium reminder',
   'body','Your current Premium period ends on '||to_char(r.term_end at time zone 'Asia/Kolkata','DD Mon YYYY, HH24:MI')||' IST. Check your subscription settings for renewal details.',
   'data',jsonb_build_object('type','renewal_reminder','route','/(tabs)/premium','days_before',r.days_left))));
  req:=net.http_post(url:='https://nearmatch-admin.vercel.app/api/push/relay',
   body:=jsonb_build_object('id',b),timeout_milliseconds:=25000,
   headers:=jsonb_build_object('Content-Type','application/json','x-job-time',stamp,
   'x-job-signature',encode(extensions.hmac('push:'||b::text||':'||stamp,signing,'sha256'),'hex')));
  update public.subscription_renewal_reminders set request_id=req where user_id=r.member and expires_at=r.term_end
   and channel='push' and days_before=r.days_left;
  queued:=queued+1;
 end loop;
 return jsonb_build_object('queued',queued);
end $$;
revoke all on function public.dispatch_renewal_reminders() from public,anon,authenticated,service_role;
select cron.alter_job((select jobid from cron.job where jobname='nearmatch_renewal_reminders_hourly'),schedule:='*/5 * * * *');

