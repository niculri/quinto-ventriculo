-- Expand panel.daily_figures() and panel.purge_old_events() retention from 90 to 365 days (full year).
create or replace function panel.daily_figures() returns jsonb language sql stable security definer set search_path to ''
set statement_timeout to '120s' as $$
  with first as materialized (
    select public.site_day(now()) - 364 as day, public.site_day_start(public.site_day(now()) - 364) as at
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
    from (select f.day + o as day from first f cross join generate_series(0, 364) as o) d
    left join by_day b on b.day = d.day;
$$;

create or replace function panel.purge_old_events() returns jsonb language plpgsql set search_path to '' as $$
declare
  v_usage integer;
  v_errors integer;
  v_traffic integer;
begin
  delete from panel.usage_events where at < now() - interval '365 days';
  get diagnostics v_usage = row_count;
  delete from panel.client_errors where at < now() - interval '365 days';
  get diagnostics v_errors = row_count;
  delete from panel.api_traffic where at < now() - interval '365 days';
  get diagnostics v_traffic = row_count;
  return jsonb_build_object('usage', v_usage, 'errors', v_errors, 'traffic', v_traffic);
end;
$$;
