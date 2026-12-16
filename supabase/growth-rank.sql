begin;
create or replace function public.growth_authorized(proof text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from vault.decrypted_secrets where name='nm_growth_automation_v1' and decrypted_secret=proof)
$$;
revoke all on function public.growth_authorized(text) from public,anon,authenticated;
grant execute on function public.growth_authorized(text) to service_role;
notify pgrst,'reload schema';
commit;
