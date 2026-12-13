-- The atlas in Administration → «Uso»: admin_atlas_usage() gives the administrator the searches, the plates opened and
-- the different students of the atlas in the last 7 and 30 days, only totals. Additive: one function.
--
-- Order: after …_activity_events.sql, then the Worker that reads it. A Worker of before does not ask for it; a Worker of
-- after against a database without it shows the block without figures.
-- No backslash escapes inside a string (the Supabase connector turns them into the character).

-- → { today, last_7: { searches, plates_opened, students }, last_30: { … } }: site days (Santiago, from 4:00),
-- today included. Exact figures, from 0 up, like admin_usage() for the panel; never a row per student.
-- Errors: 'session_closed' (28000), 'admin_only' (42501).
create function public.admin_atlas_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.site_day(now());
  v_result jsonb;
begin
  perform public.require_admin_session();
  with atlas as (
    select a.user_id, a.kind, public.site_day(a.occurred_at) as day
      from public.activity_events a
     where a.kind in ('atlas_search', 'plate_open')
       and a.occurred_at >= public.site_day_start(v_today - 29)
  ),
  periods as (
    select p.name, jsonb_build_object(
             'searches', count(x.kind) filter (where x.kind = 'atlas_search'),
             'plates_opened', count(x.kind) filter (where x.kind = 'plate_open'),
             'students', count(distinct x.user_id)) as figures
      from (values ('last_7', 7), ('last_30', 30)) as p (name, days)
      left join atlas x on x.day > v_today - p.days
     group by p.name
  )
  select jsonb_build_object(
           'today', v_today,
           'last_7', (select f.figures from periods f where f.name = 'last_7'),
           'last_30', (select f.figures from periods f where f.name = 'last_30'))
    into v_result;
  return v_result;
end;
$$;

revoke execute on function public.admin_atlas_usage() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.admin_atlas_usage() from anon;
    grant execute on function public.admin_atlas_usage() to authenticated;
  end if;
end $$;

