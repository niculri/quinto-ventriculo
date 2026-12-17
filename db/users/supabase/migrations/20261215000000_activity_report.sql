-- The board «Uso» → activity: admin_activity_report() gives the administrator what the students did on the site, from
-- activity_events and the Anki answers of study_days, only totals over students. Additive: one function.
--
-- A student is active on a site day (Santiago, from 4:00) when they have any event or answered any card that day; their
-- first activity is the earliest of both, ever.
--
-- Order: after …_activity_events.sql, then the Worker that reads it. A Worker of before does not ask for it; a Worker of
-- after against a database without it shows the board without figures.
-- No backslash escapes inside a string (the Supabase connector turns them into the character).

-- → { days, months, retention, devices, hours, sections, courses, sessions, frequency }, in snake_case:
--   days: the last 90 site days, oldest first, each { day, dau, wau, mau, new_students, page_views, study_minutes,
--     reading_minutes, events }; wau and mau are the 7 and 30 days up to it.
--   months: the last 12 calendar months { month (its first day), mau, new_students }.
--   retention: the last 8 weeks (from Monday) { week, students first active in it, weeks: [active again 1, 2… weeks
--     later] }, only the weeks that have ended.
--   The rest, over the last 30 site days: devices, hours (7 × 24 page views, Monday first, clock time in Santiago),
--   sections and courses (page views by the route's first part), sessions (study and reading, a session is a visit)
--   and frequency (students by the number of days they came, 1 to 30).
-- Errors: 'session_closed' (28000), 'admin_only' (42501).
create function public.admin_activity_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.site_day(now());
  v_from date := v_today - 89;
  v_last30 date := v_today - 29;
  v_month date := (date_trunc('month', v_today)::date - interval '11 months')::date;
  v_cohort date := date_trunc('week', v_today)::date - 49;
  v_since date := least(v_from - 29, v_month, v_cohort);
  v_result jsonb;
begin
  perform public.require_admin_session();
  with ev as materialized (
    select a.user_id, a.kind, a.device, a.path, a.visit, a.seconds, a.cards, a.occurred_at,
           public.site_day(a.occurred_at) as day
      from public.activity_events a
     where a.occurred_at >= public.site_day_start(v_from)
  ),
  anki as materialized (
    select d.user_id, d.day, sum(d.answers + d.practice)::bigint as answers
      from public.study_days d
     where d.day between v_since and v_today and d.answers + d.practice > 0
     group by d.user_id, d.day
  ),
  active as materialized (
    select a.user_id, public.site_day(a.occurred_at) as day
      from public.activity_events a
     where a.occurred_at >= public.site_day_start(v_since)
    union
    select k.user_id, k.day from anki k
  ),
  -- Each student's first activity ever, looked up by student: both tables have an index that starts with user_id.
  firsts as materialized (
    select u.user_id, least(
             (select public.site_day(min(a.occurred_at)) from public.activity_events a where a.user_id = u.user_id),
             (select min(d.day) from public.study_days d
               where d.user_id = u.user_id and d.answers + d.practice > 0)) as first_day
      from (select distinct x.user_id from active x) u
  ),
  recent as (
    select e.*,
           case
             when e.kind <> 'page_view' then null
             when e.path ~ '^/home/?$' then 'home'
             when e.path ~ '^/courses/?$' then 'career'
             when e.path ~ '^/semesters/[0-9]+/courses/[^/]+/(notes/|assessments/[^/]+/notes/?$)' then 'notes'
             when e.path ~ '^/semesters/[0-9]+/courses/[^/]+/anki(/|$)' or e.path ~ '^/anki(/|$)' then 'anki'
             when e.path ~ '^/semesters/[0-9]+/courses/[^/]+/(tests/|assessments/[^/]+/tests/?$)' then 'tests'
             when e.path ~ '^/semesters/[0-9]+/courses/[^/]+' then 'course'
             when e.path ~ '^/plates(/|$)' then 'atlas'
             when e.path ~ '^/search(/|$)' then 'search'
             when e.path ~ '^/news(/|$)' then 'news'
             when e.path ~ '^/settings(/|$)' then 'settings'
             else 'other'
           end as section,
           substring(e.path from '^/semesters/[0-9]+/courses/([^/]+)') as course_slug
      from ev e
     where e.day >= v_last30
  ),
  -- Each active day of a student covers the 7 (and 30) days that start on it: only the part that their previous active
  -- day did not cover is added, so each student counts once per day without a distinct over every pair of days.
  spans as (
    select a.user_id, a.day, lag(a.day) over (partition by a.user_id order by a.day) as prev
      from active a
     where a.day >= v_from - 29
  ),
  covered as (
    select v_from + o as day, w.size
      from spans s
     cross join (values (1), (7), (30)) as w (size)
     cross join lateral generate_series(greatest(s.day, s.prev + w.size, v_from) - v_from,
                                        least(s.day + w.size - 1, v_today) - v_from) as o
  ),
  days as (
    select g.day,
           count(c.size) filter (where c.size = 1) as dau,
           count(c.size) filter (where c.size = 7) as wau,
           count(c.size) filter (where c.size = 30) as mau
      from (select v_from + i as day from generate_series(0, 89) i) g
      left join covered c on c.day = g.day
     group by g.day
  ),
  ev_days as (
    select e.day,
           count(*) filter (where e.kind = 'page_view') as page_views,
           coalesce(sum(e.seconds) filter (where e.kind = 'study_session'), 0) as study_seconds,
           coalesce(sum(e.seconds) filter (where e.kind = 'note_read'), 0) as reading_seconds,
           count(*) as events
      from ev e
     group by e.day
  ),
  anki_days as (
    select k.day, sum(k.answers) as answers from anki k where k.day >= v_from group by k.day
  ),
  new_days as (
    select f.first_day as day, count(*) as students from firsts f where f.first_day >= v_from group by f.first_day
  ),
  month_active as (
    select date_trunc('month', a.day)::date as month, count(distinct a.user_id) as mau
      from active a
     where a.day >= v_month
     group by 1
  ),
  month_new as (
    select date_trunc('month', f.first_day)::date as month, count(*) as students
      from firsts f
     where f.first_day >= v_month
     group by 1
  ),
  months as (
    select m.month, coalesce(a.mau, 0) as mau, coalesce(n.students, 0) as new_students
      from (select (v_month + make_interval(months => i))::date as month from generate_series(0, 11) i) m
      left join month_active a on a.month = m.month
      left join month_new n on n.month = m.month
  ),
  cohorts as materialized (
    select f.user_id, date_trunc('week', f.first_day)::date as week from firsts f where f.first_day >= v_cohort
  ),
  returns as (
    select c.week, (w.week - c.week) / 7 as k, count(*) as students
      from cohorts c
      join (select distinct a.user_id, date_trunc('week', a.day)::date as week
              from active a where a.day >= v_cohort) w on w.user_id = c.user_id and w.week > c.week
     group by 1, 2
  ),
  retention as (
    select c.week,
           (select count(*) from cohorts x where x.week = c.week) as students,
           coalesce((
             select jsonb_agg(coalesce(r.students, 0) order by g.n)
               from generate_series(1, 7) as g (n)
               left join returns r on r.week = c.week and r.k = g.n
              where c.week + 7 * g.n + 7 <= v_today), '[]'::jsonb) as weeks
      from (select v_cohort + 7 * i as week from generate_series(0, 7) i) c
  ),
  devices as (
    select d.device, d.ord, count(distinct r.user_id) as students,
           count(r.kind) filter (where r.kind = 'page_view') as page_views
      from unnest(array['phone', 'tablet', 'computer']) with ordinality as d (device, ord)
      left join recent r on r.device = d.device
     group by d.device, d.ord
  ),
  hours as (
    select extract(isodow from r.occurred_at at time zone 'America/Santiago')::integer - 1 as dow,
           extract(hour from r.occurred_at at time zone 'America/Santiago')::integer as hour,
           count(*) as page_views
      from recent r
     where r.kind = 'page_view'
     group by 1, 2
  ),
  sections as (
    select s.section, s.ord, count(r.kind) as page_views, count(distinct r.user_id) as students
      from unnest(array['home', 'career', 'course', 'notes', 'anki', 'tests', 'atlas', 'search', 'news', 'settings',
                        'other']) with ordinality as s (section, ord)
      left join recent r on r.section = s.section
     group by s.section, s.ord
  ),
  courses as (
    select r.course_slug, count(*) as page_views, count(distinct r.user_id) as students
      from recent r
     where r.course_slug is not null
     group by r.course_slug
  ),
  frequency as (
    select n.days, count(x.user_id) as students
      from generate_series(1, 30) as n (days)
      left join (select a.user_id, count(*) as days from active a where a.day between v_last30 and v_today
                  group by a.user_id) x on x.days = n.days
     group by n.days
  )
  select jsonb_build_object(
    'days', (
      select jsonb_agg(jsonb_build_object(
               'day', d.day, 'dau', d.dau, 'wau', d.wau, 'mau', d.mau,
               'new_students', coalesce(n.students, 0),
               'page_views', coalesce(e.page_views, 0),
               'study_minutes', round(coalesce(e.study_seconds, 0) / 60.0)::bigint,
               'reading_minutes', round(coalesce(e.reading_seconds, 0) / 60.0)::bigint,
               'events', coalesce(e.events, 0) + coalesce(k.answers, 0)) order by d.day)
        from days d
        left join ev_days e on e.day = d.day
        left join anki_days k on k.day = d.day
        left join new_days n on n.day = d.day),
    'months', (
      select jsonb_agg(jsonb_build_object('month', m.month, 'mau', m.mau, 'new_students', m.new_students)
             order by m.month)
        from months m),
    'retention', (
      select jsonb_agg(jsonb_build_object('week', r.week, 'students', r.students, 'weeks', r.weeks) order by r.week)
        from retention r),
    'devices', (
      select jsonb_agg(jsonb_build_object('device', d.device, 'students', d.students, 'page_views', d.page_views)
             order by d.ord)
        from devices d),
    'hours', (
      select jsonb_agg(h.counts order by h.dow)
        from (select g.dow, jsonb_agg(coalesce(c.page_views, 0) order by t.hour) as counts
                from generate_series(0, 6) as g (dow)
               cross join generate_series(0, 23) as t (hour)
                left join hours c on c.dow = g.dow and c.hour = t.hour
               group by g.dow) h),
    'sections', (
      select jsonb_agg(jsonb_build_object('section', s.section, 'page_views', s.page_views, 'students', s.students)
             order by s.ord)
        from sections s),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object('course_slug', c.course_slug, 'page_views', c.page_views,
                                          'students', c.students)
             order by c.page_views desc, c.course_slug)
        from (select * from courses order by page_views desc, course_slug limit 100) c), '[]'::jsonb),
    'sessions', (
      select jsonb_build_object(
               'study', jsonb_build_object(
                 'sessions', count(distinct r.visit) filter (where r.kind = 'study_session'),
                 'minutes', round(coalesce(sum(r.seconds) filter (where r.kind = 'study_session'), 0) / 60.0)::bigint,
                 'cards', coalesce(sum(r.cards) filter (where r.kind = 'study_session'), 0),
                 'students', count(distinct r.user_id) filter (where r.kind = 'study_session')),
               'reading', jsonb_build_object(
                 'sessions', count(distinct r.visit) filter (where r.kind = 'note_read'),
                 'minutes', round(coalesce(sum(r.seconds) filter (where r.kind = 'note_read'), 0) / 60.0)::bigint,
                 'students', count(distinct r.user_id) filter (where r.kind = 'note_read')))
        from recent r),
    'frequency', (
      select jsonb_agg(jsonb_build_object('days', f.days, 'students', f.students) order by f.days)
        from frequency f))
    into v_result;
  return v_result;
end;
$$;

revoke execute on function public.admin_activity_report() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.admin_activity_report() from anon;
    grant execute on function public.admin_activity_report() to authenticated;
  end if;
end $$;
