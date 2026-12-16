-- The 55 s of the publishing functions (20261113000000_publish_speed.sql) now apply.
--
-- `alter function … set statement_timeout = '55s'` changes the setting once the function starts, but Postgres arms the
-- statement's timer when the statement starts, with PostgREST's 8 s: the setting never moved it. Measured in Supabase
-- contenido: with a limit of 1 s, release_summary() (5.6 s) was cut while it carried its 55 s, and it
-- finished when the 55 s were set by a statement before it in the same transaction. With the atlas of 13 718 plates in
-- the draft, release_summary() and release_plate_changes() (3.5 to 5.7 s each, and more when the six reads of
-- «Publicaciones» run at once) were cut at 8 s and the page answered 500.
--
-- PostgREST runs its pre-request function as a statement of its own, in the request's transaction, before the call.
-- api_time_limit() gives the request the statement_timeout of the function it calls, when that function has one of its
-- own; any other request keeps the 8 s. The decision of which functions get 55 s stays where it was, in each function
-- (db/tests timeouts.flow.test.ts). release_plate_changes() joins them.
--
-- It runs on every request to this database's API, as the role that asks, so anon and authenticated can execute it
-- too: without the grant, PostgREST would refuse their requests. It only reads pg_proc and sets a local setting.

create or replace function public.api_time_limit()
 returns void
 language plpgsql
 volatile
 set search_path to ''
as $function$
declare
  fn text := substring(coalesce(current_setting('request.path', true), '') from '/rpc/([A-Za-z0-9_]+)$');
  own text;
begin
  if fn is null then
    return;
  end if;
  select split_part(c, '=', 2) into own
    from pg_catalog.pg_proc p
    cross join lateral pg_catalog.unnest(p.proconfig) as c
   where p.pronamespace = 'public'::pg_catalog.regnamespace
     and p.proname = fn
     and c like 'statement\_timeout=%'
   limit 1;
  if own is not null then
    perform pg_catalog.set_config('statement_timeout', own, true);
  end if;
end;
$function$;

grant execute on function public.api_time_limit() to anon, authenticated, service_role;

insert into public.draft_exclusions (kind, name, reason) values
  ('function', 'api_time_limit', 'PostgREST''s pre-request: the time limit of each request to the API, not content.');

alter function public.release_plate_changes() set statement_timeout = '55s';

do $$
begin
  if exists (select from pg_catalog.pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.api_time_limit';
  end if;
end $$;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';

select public.rebuild_draft();
