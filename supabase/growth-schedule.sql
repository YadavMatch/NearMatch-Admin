begin;
-- Supabase cron uses UTC. Midnight in Kolkata is 18:30 UTC the previous day.
select cron.schedule('nearmatch_growth_prepare','45 2 * * *','select public.request_growth_brief()');
select cron.schedule('nearmatch_growth_retry','5,20,27 3 * * *','select public.request_growth_brief()');
select cron.schedule('nearmatch_growth_publish','30 3 * * *','select public.publish_growth_brief()');
create or replace function public.guard_growth_brief() returns void language plpgsql set search_path='' as $$
declare local_time timestamp:=now() at time zone 'Asia/Kolkata';
begin
 if local_time::time<time '09:00' then return; end if;
 if not exists(select from public.growth_briefs where report_date=local_time::date and method is not null) then
    perform public.publish_growth_brief();
 end if;
 if exists(select from public.growth_briefs where report_date=local_time::date and method='fallback') then
   if not exists(select from public.system_events where title='Growth research running in fallback mode' and not resolved) then
    insert into public.system_events(severity,source,title,details) values ('warning','admin','Growth research running in fallback mode','Source or AI service unavailable. Check growth_drafts diagnostic.');
   end if;
 elsif exists(select from public.growth_briefs where report_date=local_time::date and method='ai') then
   update public.system_events set resolved=true,resolved_at=now(),resolved_by='growth-monitor' where title='Growth research running in fallback mode' and not resolved;
 end if;
end $$;
revoke all on function public.guard_growth_brief() from public,anon,authenticated,service_role;
select cron.schedule('nearmatch_growth_guard','4,14,24,34,44,54 * * * *','select public.guard_growth_brief()');
commit;
