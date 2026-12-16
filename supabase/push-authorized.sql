begin;
create table if not exists public.expo_outbox(id uuid primary key default gen_random_uuid(),messages jsonb not null,queued_at timestamptz not null default now());
alter table public.expo_outbox enable row level security;
revoke all on public.expo_outbox from public,anon,authenticated,service_role;
create or replace function public.claim_expo_delivery(batch uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare payload jsonb; secret text;
begin
 delete from public.expo_outbox where id=batch and queued_at>now()-interval '2 minutes' returning messages into payload;
 if payload is null then return null;end if;
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='expo_push_access_token';
 return jsonb_build_object('messages',payload,'credential',trim(secret));
end $$;
revoke all on function public.claim_expo_delivery(uuid) from public,anon,authenticated;
grant execute on function public.claim_expo_delivery(uuid) to service_role;
create or replace function public.dispatch_admin_push(manual_id uuid, segment text, custom_title text, custom_body text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_ist_now       timestamp := (now() at time zone 'Asia/Kolkata');
  v_ist_hour      int       := extract(hour from v_ist_now)::int;
  v_ist_min       int       := extract(minute from v_ist_now)::int;
  v_ist_dow       int       := extract(dow from v_ist_now)::int;
  v_mins          int       := v_ist_hour * 60 + v_ist_min;
  v_vibe          text;
  v_campaign      record;
  v_template      record;
  v_tokens        text[];
  v_total_tokens  int       := 0;
  v_offset        int       := 1;
  v_chunk         text[];
  v_payload       jsonb;
  delivery_id uuid;
  ticket_request bigint;
  expo_key text;
  batch_id uuid;
  stamp text:=floor(extract(epoch from now()))::bigint::text;
  manual boolean:=manual_id is not null;
begin
  -- Honor IST quiet hours (22:30 to 09:00 IST).
  if not manual and (v_mins < 540 or v_mins >= 1350) then
    return jsonb_build_object('skipped', true, 'reason', 'quiet_hours_ist');
  end if;

  -- Pick the primary active campaign.
  select id, rotate_index, total_sent, cadence, audience, schedule_slots_ist, last_sent_at
    into v_campaign
    from public.push_campaigns
   where (manual and id=manual_id) or (not manual and active=true)
   order by created_at asc
   limit 1 for update skip locked;

  if not found then
    return jsonb_build_object('skipped', true, 'reason', 'no_active_campaigns');
  end if;

  if not manual and (v_campaign.cadence = 'one_time'
     or not (to_char(v_ist_now,'HH24:MI') = any(v_campaign.schedule_slots_ist))
     or (v_campaign.cadence='3x_weekly' and v_ist_dow not in (0,2,4))
     or v_campaign.last_sent_at >= date_trunc('minute',now())) then
    return jsonb_build_object('skipped',true,'reason','outside_schedule');
  end if;
  if manual and (segment is null or segment not in ('all','premium','free','inactive_3d')) then raise exception 'Invalid audience'; end if;
  select nullif(trim(decrypted_secret),'') into expo_key from vault.decrypted_secrets where name='expo_push_access_token';
  if expo_key is null then
    if not exists(select from public.system_events where title='Expo push credential missing' and not resolved) then
      insert into public.system_events(severity,source,title,details) values ('warning','admin','Expo push credential missing','Add expo_push_access_token to Supabase Vault. Dispatch skipped before rotation.');
    end if;
    return jsonb_build_object('skipped',true,'reason','missing_expo_token');
  end if;
  if manual and (custom_title is not null or custom_body is not null) then
    if coalesce(length(trim(custom_title)),0) not between 1 and 100 or coalesce(length(trim(custom_body)),0) not between 1 and 500 then raise exception 'Invalid push content'; end if;
    select null::uuid as id,custom_title as title,custom_body as body into v_template;
  else
  -- Match IST time-of-day vibe.
  if v_ist_dow in (0, 6) then
    v_vibe := 'weekend';
  elsif v_ist_hour < 12 then
    v_vibe := 'morning';
  elsif v_ist_hour < 17 then
    v_vibe := 'afternoon';
  elsif v_ist_hour < 20 then
    v_vibe := 'evening';
  else
    v_vibe := 'night';
  end if;

  -- Rotate cleanly across matching active templates (falling back to any active template).
  with matching as (
    select id, title, body, times_sent,
           row_number() over (order by created_at asc) - 1 as rn,
           count(*) over () as cnt
      from public.push_templates
     where active = true
       and slot_vibe in (v_vibe, 'any')
  )
  select id, title, body, times_sent
    into v_template
    from matching
   where rn = (coalesce(v_campaign.rotate_index, 0) % greatest(cnt, 1))
   limit 1;

  if not found then
    with fallback as (
      select id, title, body, times_sent,
             row_number() over (order by created_at asc) - 1 as rn,
             count(*) over () as cnt
        from public.push_templates
       where active = true
    )
    select id, title, body, times_sent
      into v_template
      from fallback
     where rn = (coalesce(v_campaign.rotate_index, 0) % greatest(cnt, 1))
     limit 1;
  end if;

  if not found then
    return jsonb_build_object('skipped', true, 'reason', 'no_active_templates');
  end if;

  end if;
  v_tokens := public.admin_push_targets(case when manual then segment else v_campaign.audience end);
  if cardinality(v_tokens)=0 then return jsonb_build_object('skipped',true,'reason','empty_audience'); end if;
  v_total_tokens := coalesce(array_length(v_tokens, 1), 0);

  insert into public.push_deliveries (
    campaign_id, template_id, title, body,
    recipients_count, delivered_count, failed_count
  )
  values (
    v_campaign.id, v_template.id, v_template.title, v_template.body,
    v_total_tokens, 0, 0
  ) returning id into delivery_id;

  select decrypted_secret into strict expo_key from vault.decrypted_secrets where name='nm_growth_automation_v1';
  delete from public.expo_outbox where queued_at<now()-interval '30 minutes';
  -- Dispatch in Expo-recommended batches of 100 via pg_net.
  while v_offset <= v_total_tokens loop
    v_chunk := v_tokens[v_offset : least(v_offset + 99, v_total_tokens)];
    select jsonb_agg(
             jsonb_build_object(
               'to', tok,
               'sound', 'default',
               'title', v_template.title,
               'body', v_template.body,
               'data', jsonb_build_object('type', 'campaign', 'route', '/(tabs)')
             )
           )
      into v_payload
      from unnest(v_chunk) as tok;

    if v_payload is not null then
      insert into public.expo_outbox(messages) values(v_payload) returning id into batch_id;
      ticket_request := net.http_post(
        url:='https://nearmatch-admin.vercel.app/api/push/relay',
        body:=jsonb_build_object('id',batch_id),timeout_milliseconds:=25000,
        headers:=jsonb_build_object('Content-Type','application/json','x-job-time',stamp,
         'x-job-signature',encode(extensions.hmac('push:'||batch_id::text||':'||stamp,expo_key,'sha256'),'hex')));
      insert into public.admin_push_batches(request_id,delivery,size)
        values(ticket_request,delivery_id,cardinality(v_chunk));
    end if;

    v_offset := v_offset + 100;
  end loop;

  update public.push_campaigns
     set rotate_index = coalesce(rotate_index, 0) + case when v_template.id is null then 0 else 1 end,
         last_sent_at = now(),
         total_sent   = coalesce(total_sent, 0) + v_total_tokens
   where id = v_campaign.id;

  update public.push_templates
     set times_sent = coalesce(times_sent, 0) + 1
   where id = v_template.id;

  return jsonb_build_object(
    'ok', true,'queued',true,
    'vibe', v_vibe,
    'title', v_template.title,
    'recipients', v_total_tokens
  );
end;
$$;


revoke all on function public.dispatch_admin_push(uuid,text,text,text) from public,anon,authenticated,service_role;
create or replace function public.dispatch_scheduled_push_campaign()
returns jsonb language sql security definer set search_path='' as $$
select public.dispatch_admin_push(null,null,null,null)
$$;
revoke all on function public.dispatch_scheduled_push_campaign() from public,anon,authenticated,service_role;
create or replace function public.send_manual_campaign(manual_id uuid, segment text, custom_title text, custom_body text)
returns jsonb language sql security definer set search_path='' as $$
select public.dispatch_admin_push(manual_id,segment,custom_title,custom_body) where manual_id is not null
$$;
revoke all on function public.send_manual_campaign(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.send_manual_campaign(uuid,text,text,text) to service_role;
create or replace function public.expo_push_ready() returns boolean language sql stable security definer set search_path='' as $$
select exists(select from vault.decrypted_secrets where name='expo_push_access_token' and length(trim(decrypted_secret))>0)
$$;
revoke all on function public.expo_push_ready() from public,anon,authenticated;
grant execute on function public.expo_push_ready() to service_role;
notify pgrst,'reload schema';
commit;
