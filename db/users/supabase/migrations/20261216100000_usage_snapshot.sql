-- «Uso» computed ahead: every 10 minutes pg_cron keeps in usage_snapshot what admin_usage(), admin_atlas_usage() and
-- admin_activity_report() give, and the panel reads that one row instead of computing it each time (1 to 4 s, more as
-- the students grow).
--
--   * usage_figures(p), usage_atlas_figures() and usage_activity_figures() are those three functions' figures, without
--     the session check: nobody but their owner runs them (the job, and the functions below after the check).
--   * admin_usage(), admin_atlas_usage() and admin_activity_report() keep their arguments, result and errors: the
--     session check, then the figures. A Worker of before works the same.
--   * usage_snapshot holds the last figures and the catalog's groups they were counted with (the users' database does
--     not know the content: the Worker sends them, with their hash, the first time and when the catalog changes).
--   * admin_usage_snapshot() reads it; admin_refresh_usage(p, hash) saves the groups and computes it now («Recalcular»,
--     a new catalog).
--
-- Order: after …_activity_report.sql, then the Worker that reads the snapshot. A Worker of before keeps computing on
-- each visit.
-- No backslash escapes inside a string (the Supabase connector turns them into the character).

-- 1. The figures, without the session check ---------------------------------------------------------------------

create function public.usage_figures(p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_today date := public.site_day(now());
  -- Monday of the 12th week back (this one is the 12th).
  v_from date := date_trunc('week', v_today)::date - 77;
  v_since timestamptz;
  v_list_from date := v_today - 29;
  v_list_since timestamptz;
  v_decks jsonb;
  v_quizzes jsonb;
  v_zero jsonb := jsonb_build_object('active_students', 0, 'new_students', 0, 'anki_answers', 0,
    'new_cards', 0, 'rounds_started', 0, 'rounds_finished', 0);
  v_periods jsonb;
  v_lists jsonb;
  v_invited jsonb;
  v_activation jsonb;
  v_exact boolean;
begin
  if p is null then
    p := '{}'::jsonb;
  end if;
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 2000000 then
    raise exception 'admin_usage: expected { "decks": {…}, "quizzes": {…} }' using errcode = '22023';
  end if;
  v_decks := coalesce(p -> 'decks', '{}'::jsonb);
  v_quizzes := coalesce(p -> 'quizzes', '{}'::jsonb);
  if jsonb_typeof(v_decks) <> 'object' or jsonb_typeof(v_quizzes) <> 'object' then
    raise exception 'admin_usage: "decks" and "quizzes" are objects' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p -> 'exact', 'false'::jsonb)) <> 'boolean' then
    raise exception 'admin_usage: "exact" is true or false' using errcode = '22023';
  end if;
  -- A Worker of before this migration sends no `exact` and refuses a list with fewer than 5 students.
  v_exact := coalesce((p -> 'exact')::boolean, false);
  if (select count(*) from jsonb_object_keys(v_decks)) > 20000
     or (select count(*) from jsonb_object_keys(v_quizzes)) > 5000 then
    raise exception 'admin_usage: too many decks or tests' using errcode = '22023';
  end if;
  if exists (
       select 1 from jsonb_each(v_decks) e
        where e.key !~ '^[0-9]{1,20}$' or jsonb_typeof(e.value) <> 'array' or jsonb_array_length(e.value) <> 3
           or exists (select 1 from jsonb_array_elements(e.value) x where jsonb_typeof(x) not in ('string', 'null')))
     or exists (
       select 1 from jsonb_each(v_quizzes) e
        where e.key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or jsonb_typeof(e.value) <> 'array'
           or jsonb_array_length(e.value) <> 2
           or exists (select 1 from jsonb_array_elements(e.value) x where jsonb_typeof(x) not in ('string', 'null'))) then
    raise exception 'admin_usage: a deck is [unit, assessment, course] and a test [assessment, course]'
      using errcode = '22023';
  end if;
  v_since := public.site_day_start(v_from);
  v_list_since := public.site_day_start(v_list_from);

  -- Each day, each week and the three totals.
  with facts as (
    select d.user_id, d.day, (d.answers + d.practice)::bigint as answers, d.new_seen::bigint as new_seen,
           0::bigint as started, 0::bigint as finished, false as joined, (d.answers + d.practice) > 0 as active
      from public.study_days d
     where d.day between v_from and v_today
    union all
    select r.user_id, public.site_day(r.started_at), 0, 0, 1, 0, false, true
      from public.quiz_rounds r
     where r.started_at >= v_since
    union all
    select r.user_id, public.site_day(r.finished_at), 0, 0, 0, 1, false, true
      from public.quiz_rounds r
     where r.finished_at >= v_since
    union all
    select a.user_id, a.day, 0, 0, 0, 0, false, true
      from (select distinct q.user_id, public.site_day(q.answered_at) as day
              from public.quiz_answers q
             where q.answered_at >= v_since) a
    union all
    select pr.id, public.site_day(pr.created_at), 0, 0, 0, 0, true, false
      from public.profiles pr
     where pr.created_at >= v_since
  ),
  bucketed as (
    select b.kind, b.key, f.user_id, f.answers, f.new_seen, f.started, f.finished, f.joined, f.active
      from facts f
     cross join lateral (values
       ('day', case when f.day > v_today - 30 then f.day end),
       ('week', date_trunc('week', f.day)::date),
       ('today', case when f.day = v_today then v_today end),
       ('last_7', case when f.day > v_today - 7 then v_today end),
       ('last_30', case when f.day > v_today - 30 then v_today end)) as b(kind, key)
     where b.key is not null and f.day between v_from and v_today
  ),
  figures as (
    select x.kind, x.key, jsonb_build_object(
             'active_students', count(distinct x.user_id) filter (where x.active),
             'new_students', count(distinct x.user_id) filter (where x.joined),
             'anki_answers', sum(x.answers)::bigint,
             'new_cards', sum(x.new_seen)::bigint,
             'rounds_started', sum(x.started)::bigint,
             'rounds_finished', sum(x.finished)::bigint) as j
      from bucketed x
     group by x.kind, x.key
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'today', coalesce((select f.j from figures f where f.kind = 'today'), v_zero),
      'last_7', coalesce((select f.j from figures f where f.kind = 'last_7'), v_zero),
      'last_30', coalesce((select f.j from figures f where f.kind = 'last_30'), v_zero)),
    'days', (select jsonb_agg(jsonb_build_object('day', g.d) || coalesce(f.j, v_zero) order by g.d)
               from (select v_today - 29 + i as d from generate_series(0, 29) i) g
               left join figures f on f.kind = 'day' and f.key = g.d),
    'weeks', (select jsonb_agg(jsonb_build_object('week', g.d) || coalesce(f.j, v_zero) order by g.d)
                from (select v_from + 7 * i as d from generate_series(0, 11) i) g
                left join figures f on f.kind = 'week' and f.key = g.d))
    into v_periods;

  -- The most used of the last 30 days, and by course and assessment.
  with map as (
    select e.key as deck_id, e.value ->> 0 as unit_id, e.value ->> 1 as assessment_id, e.value ->> 2 as course_id
      from jsonb_each(v_decks) e
  ),
  qmap as (
    select e.key as quiz_id, e.value ->> 0 as assessment_id, e.value ->> 1 as course_id
      from jsonb_each(v_quizzes) e
  ),
  anki as (
    select d.user_id, d.deck_id, (d.answers + d.practice)::bigint as answers, d.new_seen::bigint as new_seen
      from public.study_days d
     where d.day between v_list_from and v_today and d.answers + d.practice > 0
  ),
  tests as (
    select r.user_id, r.quiz_id,
           (r.started_at >= v_list_since)::integer::bigint as started,
           (r.finished_at is not null and r.finished_at >= v_list_since)::integer::bigint as finished
      from public.quiz_rounds r
     where r.started_at >= v_list_since or r.finished_at >= v_list_since
    union all
    select distinct q.user_id, q.quiz_id, 0::bigint, 0::bigint
      from public.quiz_answers q
     where q.answered_at >= v_list_since
  ),
  -- Everything a student did in a course or an assessment, in one shape.
  grouped as (
    select a.user_id, m.course_id, m.assessment_id, a.answers, a.new_seen, 0::bigint as started, 0::bigint as finished
      from anki a join map m on m.deck_id = a.deck_id
    union all
    select t.user_id, q.course_id, q.assessment_id, 0, 0, t.started, t.finished
      from tests t join qmap q on q.quiz_id = t.quiz_id
  ),
  units as (
    select m.unit_id, count(distinct a.user_id) as students, sum(a.answers)::bigint as answers,
           sum(a.new_seen)::bigint as new_seen
      from anki a join map m on m.deck_id = a.deck_id
     where m.unit_id is not null
     group by m.unit_id
    having v_exact or count(distinct a.user_id) >= 5
  ),
  quizzes as (
    select t.quiz_id, count(distinct t.user_id) as students,
           sum(t.started)::bigint as started,
           sum(t.finished)::bigint as finished
      from tests t
     group by t.quiz_id
    having v_exact or count(distinct t.user_id) >= 5
  ),
  courses as (
    select g.course_id, count(distinct g.user_id) as students,
           sum(g.answers)::bigint as answers,
           sum(g.new_seen)::bigint as new_seen,
           sum(g.started)::bigint as started,
           sum(g.finished)::bigint as finished
      from grouped g
     where g.course_id is not null
     group by g.course_id
    having v_exact or count(distinct g.user_id) >= 5
  ),
  assessments as (
    select g.assessment_id, min(g.course_id) as course_id, count(distinct g.user_id) as students,
           sum(g.answers)::bigint as answers,
           sum(g.new_seen)::bigint as new_seen,
           sum(g.started)::bigint as started,
           sum(g.finished)::bigint as finished
      from grouped g
     where g.assessment_id is not null
     group by g.assessment_id
    having v_exact or count(distinct g.user_id) >= 5
  )
  select jsonb_build_object(
    'decks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'deck_id', u.unit_id, 'students', u.students, 'answers', u.answers,
               'new_cards', u.new_seen)
             order by u.students desc, u.answers desc, u.unit_id)
        from (select * from units order by students desc, answers desc, unit_id limit 10) u), '[]'::jsonb),
    'quizzes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'quiz_id', q.quiz_id, 'students', q.students,
               'rounds_started', q.started,
               'rounds_finished', q.finished)
             order by q.students desc, q.started desc, q.quiz_id)
        from (select * from quizzes order by students desc, started desc, quiz_id limit 10) q), '[]'::jsonb),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
               'course_id', c.course_id, 'students', c.students,
               'anki_answers', c.answers,
               'new_cards', c.new_seen,
               'rounds_started', c.started,
               'rounds_finished', c.finished)
             order by c.students desc, c.course_id)
        from (select * from courses order by students desc, course_id limit 50) c), '[]'::jsonb),
    'assessments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment_id', s.assessment_id, 'course_id', s.course_id, 'students', s.students,
               'anki_answers', s.answers,
               'new_cards', s.new_seen,
               'rounds_started', s.started,
               'rounds_finished', s.finished)
             order by s.students desc, s.assessment_id)
        from (select * from assessments order by students desc, assessment_id limit 100) s), '[]'::jsonb))
    into v_lists;

  -- The invited who have an account (they signed in at least once) and those who never did.
  select jsonb_build_object(
           'signed_in', count(u.id),
           'never', count(*) - count(u.id))
    into v_invited
    from public.invited_emails i
    left join auth.users u on lower(u.email) = i.email;

  -- Activation (EXP-C8): of the accounts created 7 days ago or more, those that answered within 7 days of being created.
  select jsonb_build_object(
           'eligible', z.eligible,
           'activated', z.activated,
           'not_activated', z.eligible - z.activated,
           'percent', case when z.eligible > 0 then round(100.0 * z.activated / z.eligible)::integer end)
    into v_activation
    from (
      select count(*) as eligible, count(*) filter (where y.ok) as activated
        from (
          select exists (
                   select 1 from public.review_log l
                    where l.user_id = pr.id and l.rating is not null
                      and l.reviewed_at <= pr.created_at + interval '7 days')
                 or exists (
                   select 1 from public.quiz_answers q
                    where q.user_id = pr.id and q.answered_at <= pr.created_at + interval '7 days') as ok
            from public.profiles pr
           where pr.created_at <= now() - interval '7 days') y) z;

  return jsonb_build_object(
    'generated_at', now(),
    'today', v_today,
    'time_zone', 'America/Santiago')
    || case when v_exact then '{}'::jsonb else jsonb_build_object('min_students', 5) end
    || v_periods || v_lists
    || jsonb_build_object('invited', v_invited, 'activation', v_activation);
end;
$function$;

create function public.usage_atlas_figures()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_today date := public.site_day(now());
  v_result jsonb;
begin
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
$function$;

create function public.usage_activity_figures()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_today date := public.site_day(now());
  v_from date := v_today - 89;
  v_last30 date := v_today - 29;
  v_month date := (date_trunc('month', v_today)::date - interval '11 months')::date;
  v_cohort date := date_trunc('week', v_today)::date - 49;
  v_since date := least(v_from - 29, v_month, v_cohort);
  v_result jsonb;
begin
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
$function$;

-- 2. The administrator's functions: the session check, then the figures -------------------------------------------

create or replace function public.admin_usage(p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin_session();
  return public.usage_figures(p);
end;
$$;

create or replace function public.admin_atlas_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin_session();
  return public.usage_atlas_figures();
end;
$$;

create or replace function public.admin_activity_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin_session();
  return public.usage_activity_figures();
end;
$$;

-- 3. The snapshot -------------------------------------------------------------------------------------------------

create table public.usage_snapshot (
  id smallint primary key default 1 check (id = 1),
  -- What admin_usage() takes: each deck's and test's unit, assessment and course, from the catalog.
  groups jsonb not null,
  -- The Worker's hash of those groups: a different one means the catalog changed.
  groups_hash text not null check (length(groups_hash) between 1 and 128),
  usage jsonb,
  atlas jsonb,
  activity jsonb,
  computed_at timestamptz,
  took_ms integer
);

alter table public.usage_snapshot enable row level security;
revoke all on public.usage_snapshot from public, anon, authenticated;

-- → the figures computed now, or null while no Worker has sent the groups. Run by the job and by admin_refresh_usage().
create function public.refresh_usage_snapshot()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  started timestamptz := clock_timestamp();
  v_groups jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('refresh_usage_snapshot'));
  select s.groups into v_groups from public.usage_snapshot s where s.id = 1;
  if v_groups is null then
    return null;
  end if;
  update public.usage_snapshot s
     set usage = public.usage_figures(v_groups || jsonb_build_object('exact', true)),
         atlas = public.usage_atlas_figures(),
         activity = public.usage_activity_figures(),
         computed_at = now(),
         took_ms = (extract(epoch from clock_timestamp() - started) * 1000)::integer
   where s.id = 1;
  return jsonb_build_object('computed_at', now(),
    'took_ms', (extract(epoch from clock_timestamp() - started) * 1000)::integer);
end;
$$;

-- → { computed_at, groups_hash, usage, atlas, activity }, or null before the first one.
-- Errors: 'session_closed' (28000), 'admin_only' (42501).
create function public.admin_usage_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform public.require_admin_session();
  select jsonb_build_object('computed_at', s.computed_at, 'groups_hash', s.groups_hash, 'usage', s.usage,
           'atlas', s.atlas, 'activity', s.activity)
    into v_result
    from public.usage_snapshot s
   where s.id = 1 and s.computed_at is not null;
  return v_result;
end;
$$;

-- Saves the catalog's groups (as admin_usage() takes them, without «exact») and computes the snapshot now; → what
-- admin_usage_snapshot() gives. Errors: 'session_closed' (28000), 'admin_only' (42501), 22023 when p or the hash do
-- not fit.
create function public.admin_refresh_usage(p jsonb, p_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin_session();
  if p is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 2000000 then
    raise exception 'admin_refresh_usage: the groups are an object of up to 2 MB' using errcode = '22023';
  end if;
  if p_hash is null or length(p_hash) not between 1 and 128 then
    raise exception 'admin_refresh_usage: the hash has 1 to 128 characters' using errcode = '22023';
  end if;
  -- Checked here, before they are kept for the job: the same errors admin_usage() gives.
  perform public.usage_figures(p || jsonb_build_object('exact', true));
  insert into public.usage_snapshot (id, groups, groups_hash)
  values (1, p - 'exact', p_hash)
  on conflict (id) do update set groups = excluded.groups, groups_hash = excluded.groups_hash;
  perform public.refresh_usage_snapshot();
  return public.admin_usage_snapshot();
end;
$$;

-- 4. Privileges ---------------------------------------------------------------------------------------------------

revoke execute on function public.usage_figures(jsonb), public.usage_atlas_figures(),
  public.usage_activity_figures(), public.refresh_usage_snapshot()
  from public, anon, authenticated, service_role;
revoke execute on function public.admin_usage_snapshot(), public.admin_refresh_usage(jsonb, text)
  from public, anon;
grant execute on function public.admin_usage_snapshot(), public.admin_refresh_usage(jsonb, text) to authenticated;
grant execute on function public.admin_usage_snapshot(), public.admin_refresh_usage(jsonb, text) to service_role;

-- 5. Every 10 minutes ---------------------------------------------------------------------------------------------

-- cron.schedule() with a name that already exists changes that job. PGlite has no pg_cron. Until the Worker sends the
-- groups, the job does nothing.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('refresh-usage-snapshot', '*/10 * * * *', 'select public.refresh_usage_snapshot()');
  elsif exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension pg_cron with schema pg_catalog;
    perform cron.schedule('refresh-usage-snapshot', '*/10 * * * *', 'select public.refresh_usage_snapshot()');
  end if;
end $$;
