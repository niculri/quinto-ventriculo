-- What «Uso» charts day by day, and how long the API takes to answer, added up every ten minutes.
create table panel.api_traffic (
  at timestamptz not null,
  area text not null,
  requests integer not null,
  errors integer not null,
  -- How many answers took each time of `TRAFFIC_BOUNDS` (apps/api/src/ports/traffic.ts), and the last, longer than all of them.
  took integer[] not null,
  primary key (at, area)
);
grant select, insert, update, delete on panel.api_traffic to service_role;

create function panel.record_traffic(p jsonb) returns void language sql set search_path to '' as $$
  insert into panel.api_traffic as t (at, area, requests, errors, took)
  select e.at, e.area, e.requests, e.errors, e.took
    from jsonb_to_recordset(p) as e(at timestamptz, area text, requests integer, errors integer, took integer[])
   order by e.at, e.area
  on conflict (at, area) do update
     set requests = t.requests + excluded.requests,
         errors = t.errors + excluded.errors,
         took = (select array_agg(coalesce(u.a, 0) + coalesce(u.b, 0) order by u.i)
                   from unnest(t.took, excluded.took) with ordinality as u(a, b, i));
$$;

-- By steps of `step_seconds` since `since`: the step's number, from 0.
create function panel.traffic_by_step(since timestamptz, step_seconds integer) returns jsonb
language sql stable set search_path to '' as $$
  with rows as (
    select floor(extract(epoch from t.at - traffic_by_step.since) / step_seconds)::integer as step, t.*
      from panel.api_traffic t where t.at >= traffic_by_step.since
  ), totals as (
    select r.step, r.area, sum(r.requests) as requests, sum(r.errors) as errors from rows r group by 1, 2
  ), times as (
    select x.step, x.area, jsonb_agg(x.n order by x.i) as took
      from (select r.step, r.area, u.i, sum(u.n) as n
              from rows r cross join lateral unnest(r.took) with ordinality as u(n, i) group by 1, 2, 3) x
     group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object('step', t.step, 'area', t.area, 'requests', t.requests,
                                               'errors', t.errors, 'took', m.took) order by t.step, t.area), '[]')
    from totals t join times m using (step, area);
$$;

-- As its owner: it only gives totals, and reads the students' tables without their row-level security.
create function panel.daily_figures() returns jsonb language sql stable security definer set search_path to ''
set statement_timeout to '120s' as $$
  with first as materialized (
    select public.site_day(now()) - 89 as day, public.site_day_start(public.site_day(now()) - 89) as at
  ), facts (day, figure, n) as (
    select public.site_day(p.created_at), 'accounts', count(*) from public.profiles p
     where p.created_at >= (select f.at from first f) group by 1
    union all
    select x.day, 'studying', count(distinct x.user_id)
      from (select d.user_id, d.day from public.study_days d
             where d.day >= (select f.day from first f) and d.answers + d.practice > 0
            union all
            select q.user_id, public.site_day(q.answered_at) from public.quiz_answers q
             where q.answered_at >= (select f.at from first f)) x group by 1
    union all
    select d.day, v.figure, sum(v.n)
      from public.study_days d
     cross join lateral (values ('cards', d.answers + d.practice), ('newCards', d.new_seen)) as v (figure, n)
     where d.day >= (select f.day from first f) group by 1, 2
    union all
    select public.site_day(q.answered_at), 'quizAnswers', count(*) from public.quiz_answers q
     where q.answered_at >= (select f.at from first f) group by 1
    union all
    select public.site_day(r.started_at), 'roundsStarted', count(*) from public.quiz_rounds r
     where r.started_at >= (select f.at from first f) group by 1
    union all
    select public.site_day(r.finished_at), 'roundsFinished', count(*) from public.quiz_rounds r
     where r.finished_at >= (select f.at from first f) group by 1
    union all
    select public.site_day(a.occurred_at), case a.kind when 'plate_open' then 'plates' else 'atlasSearches' end, count(*)
      from public.activity_events a
     where a.kind in ('plate_open', 'atlas_search') and a.occurred_at >= (select f.at from first f) group by 1, 2
    union all
    select public.site_day(c.created_at), 'reports', count(*) from public.content_reports c
     where c.created_at >= (select f.at from first f) group by 1
    union all
    select public.site_day(e.at),
           case e.kind when 'note' then 'notes' when 'deck' then 'decks' when 'quiz' then 'quizzes' else 'searches' end,
           count(*)
      from panel.usage_events e where e.at >= (select f.at from first f) group by 1, 2
    union all
    select public.site_day(e.at), 'errors', count(*) from panel.client_errors e
     where e.at >= (select f.at from first f) group by 1
  ), by_day as (
    select f.day, jsonb_object_agg(f.figure, f.n) as figures from facts f group by 1
  )
  select jsonb_agg(jsonb_build_object('day', d.day, 'accounts', 0, 'studying', 0, 'cards', 0, 'newCards', 0,
           'quizAnswers', 0, 'roundsStarted', 0, 'roundsFinished', 0, 'plates', 0, 'atlasSearches', 0, 'reports', 0,
           'notes', 0, 'decks', 0, 'quizzes', 0, 'searches', 0, 'errors', 0) || coalesce(b.figures, '{}') order by d.day)
    from (select f.day + o as day from first f cross join generate_series(0, 89) as o) d
    left join by_day b on b.day = d.day;
$$;

create or replace function panel.purge_old_events() returns jsonb language plpgsql set search_path to '' as $$
declare
  v_usage integer;
  v_errors integer;
  v_traffic integer;
begin
  delete from panel.usage_events where at < now() - interval '90 days';
  get diagnostics v_usage = row_count;
  delete from panel.client_errors where at < now() - interval '90 days';
  get diagnostics v_errors = row_count;
  delete from panel.api_traffic where at < now() - interval '90 days';
  get diagnostics v_traffic = row_count;
  return jsonb_build_object('usage', v_usage, 'errors', v_errors, 'traffic', v_traffic);
end;
$$;

revoke all on function panel.record_traffic(jsonb), panel.traffic_by_step(timestamptz, integer), panel.daily_figures() from public;
grant execute on function panel.record_traffic(jsonb), panel.traffic_by_step(timestamptz, integer), panel.daily_figures() to service_role;
