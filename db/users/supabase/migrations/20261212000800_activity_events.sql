-- What each student does on the site, kept to study how it is used: pages seen, notes read, study sessions and the
-- atlas. Additive: one table and two functions; export_my_data() is the same with the table added.
--
--   * activity_events keeps one row per event, as long as the account exists (on delete cascade takes it with the
--     account, also when it is deleted for being inactive). Nobody reads or writes it by hand: the student only adds
--     to it through record_activity() and sees it in export_my_data(); an administrator only gets totals.
--   * record_activity(p) takes a batch of events. It keeps nothing of a student who has not accepted a privacy policy
--     that announces it (activity_limits().privacy_from or later), and keeps at most `per_day` events of the last 24
--     hours per student: what goes over is dropped. It gives back how many it kept.
--   * What the database already keeps is not repeated here: the tests (and the gymkana's writing mode) are their rounds
--     in quiz_rounds (started, finished or left, with the questions and the right answers), and each card answered is
--     in review_log. A study session (also the gymkana's Anki mode and the final review) is an event: the time on it,
--     and whether it reached the end, are kept nowhere else.
--
-- Order: this migration, then the web that sends the events. A web of before sends nothing; a web of after against a
-- database without it gets its batches refused, and the student sees nothing of it.
-- No backslash escapes inside a string (the Supabase connector turns them into the character).

-- 1. The events ---------------------------------------------------------------------------------------------------

create table public.activity_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('page_view', 'note_read', 'study_session', 'atlas_search', 'plate_open')),
  occurred_at timestamptz not null,
  device text not null check (device in ('phone', 'tablet', 'computer')),
  -- page_view: the route, without its query nor its fragment.
  path text check (char_length(path) <= 300 and path ~ '^/[^?#[:cntrl:]]*$'),
  -- note_read: the note; study_session: the deck or the node studied; plate_open: the plate.
  target text check (char_length(target) between 1 and 120),
  -- note_read and study_session: the same for every part of one visit to the page (a part ends when the tab hides).
  visit uuid,
  -- Seconds with the tab visible.
  seconds integer check (seconds between 0 and 86400),
  cards integer check (cards between 0 and 10000),
  -- study_session: an assessment's final review (practice that changes no date) rather than studying the deck.
  final_review boolean,
  -- study_session: the part that ended because nothing was left (the day's cards, the final review's round), not
  -- because the student left the page or hid the tab.
  finished boolean,
  -- atlas_search: the books it was narrowed to (none: all) and how many plates it found; never what was searched.
  books text[] check (cardinality(books) <= 20),
  results integer check (results between 0 and 1000000),
  constraint activity_events_shape check (
    case kind
      when 'page_view' then
        num_nonnulls(path) = 1
        and num_nonnulls(target, visit, seconds, cards, final_review, finished, books, results) = 0
      when 'note_read' then
        target ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and num_nonnulls(visit, seconds) = 2
        and num_nonnulls(path, cards, final_review, finished, books, results) = 0
      when 'study_session' then
        target ~ '^[0-9]{1,20}$' and num_nonnulls(visit, seconds, cards, final_review, finished) = 5
        and num_nonnulls(path, books, results) = 0
      when 'atlas_search' then
        num_nonnulls(books, results) = 2
        and num_nonnulls(path, target, visit, seconds, cards, final_review, finished) = 0
      when 'plate_open' then
        target ~ '^[a-z0-9]+:[a-z0-9]+(-[a-z0-9]+)*$' and char_length(target) <= 80
        and num_nonnulls(path, visit, seconds, cards, final_review, finished, books, results) = 0
    end)
);

-- By student, by kind and by date.
create index activity_events_user on public.activity_events (user_id, occurred_at);
create index activity_events_kind on public.activity_events (kind, occurred_at);
create index activity_events_occurred on public.activity_events (occurred_at);

alter table public.activity_events enable row level security;
revoke all on public.activity_events from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke all on public.activity_events from anon, authenticated;
  end if;
end $$;

-- 2. Recording them -----------------------------------------------------------------------------------------------

-- The same numbers as ACTIVITY_LIMITS in @qv/schema: events per call and per student in 24 hours, and the first
-- privacy policy version that announces the recording.
create function public.activity_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('per_call', 50, 'per_day', 3000, 'privacy_from', '7');
$$;

-- p: { "events": [event, …] }, 1 to per_call of them. An event has exactly the keys of its kind:
--   { kind: "page_view", at, device, path }
--   { kind: "note_read", at, device, note, visit, seconds }
--   { kind: "study_session", at, device, deck, visit, cards, seconds, final, finished }
--   { kind: "atlas_search", at, device, books, results }
--   { kind: "plate_open", at, device, plate }
-- `at` (ISO) is when it happened in the browser; it is kept between an hour ago and now.
-- → how many events it kept: 0 without the privacy policy accepted, fewer than sent past the daily limit.
-- Errors: 'not_allowed' (42501) without an open session of an allowed student, 22023 for anything that does not fit.
create function public.record_activity(p jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_limits jsonb := public.activity_limits();
  v_events jsonb;
  v_room integer;
  v_kept integer;
begin
  if me is null or not coalesce(public.token_session_open(), false)
     or not coalesce(public.is_allowed_user(), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'events') is distinct from 'array'
     or octet_length(p::text) > 64000 then
    raise exception 'record_activity: expected { "events": [...] }' using errcode = '22023';
  end if;
  v_events := p -> 'events';
  if jsonb_array_length(v_events) not between 1 and (v_limits ->> 'per_call')::integer then
    raise exception 'record_activity: 1 to % events per call', v_limits ->> 'per_call' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_events) e where jsonb_typeof(e) <> 'object') then
    raise exception 'record_activity: each event is an object' using errcode = '22023';
  end if;
  -- Exactly the keys of its kind, each of its type; the table's checks do the rest.
  if exists (
       select 1 from jsonb_array_elements(v_events) e
        where (select array_agg(k collate "C" order by k collate "C") from jsonb_object_keys(e) k)
                is distinct from (case e ->> 'kind'
                  when 'page_view' then array['at', 'device', 'kind', 'path']
                  when 'note_read' then array['at', 'device', 'kind', 'note', 'seconds', 'visit']
                  when 'study_session' then
                    array['at', 'cards', 'deck', 'device', 'final', 'finished', 'kind', 'seconds', 'visit']
                  when 'atlas_search' then array['at', 'books', 'device', 'kind', 'results']
                  when 'plate_open' then array['at', 'device', 'kind', 'plate']
                end)
           or exists (select 1 from jsonb_each(e) f
                       where jsonb_typeof(f.value) <> case
                               when f.key in ('seconds', 'cards', 'results') then 'number'
                               when f.key in ('final', 'finished') then 'boolean'
                               when f.key = 'books' then 'array'
                               else 'string'
                             end)
           or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(e -> 'books') = 'array'
                                                              then e -> 'books' else '[]'::jsonb end) b
                       where jsonb_typeof(b) <> 'string' or char_length(b #>> '{}') > 40
                          or (b #>> '{}') !~ '^[a-z0-9]+(-[a-z0-9]+)*$')) then
    raise exception 'record_activity: an event does not have the keys of its kind' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('activity_events:' || me::text, 0));
  if not exists (
       select 1 from public.legal_acceptances a
        where a.user_id = me
          and string_to_array(a.privacy_version, '.')::integer[]
              >= string_to_array(v_limits ->> 'privacy_from', '.')::integer[]) then
    return 0;
  end if;
  select greatest(0, (v_limits ->> 'per_day')::integer - count(*))::integer into v_room
    from public.activity_events a
   where a.user_id = me and a.occurred_at > now() - interval '1 day';

  begin
    insert into public.activity_events
      (user_id, kind, occurred_at, device, path, target, visit, seconds, cards, final_review, finished, books, results)
    select me, x.e ->> 'kind',
           least(greatest((x.e ->> 'at')::timestamptz, now() - interval '1 hour'), now()),
           x.e ->> 'device', x.e ->> 'path', coalesce(x.e ->> 'note', x.e ->> 'deck', x.e ->> 'plate'),
           (x.e ->> 'visit')::uuid, (x.e ->> 'seconds')::integer, (x.e ->> 'cards')::integer,
           (x.e ->> 'final')::boolean, (x.e ->> 'finished')::boolean,
           case when x.e ? 'books' then array(select jsonb_array_elements_text(x.e -> 'books')) end,
           (x.e ->> 'results')::integer
      from jsonb_array_elements(v_events) with ordinality as x (e, i)
     where x.i <= v_room
     order by x.i;
  exception when data_exception or check_violation or not_null_violation then
    raise exception 'record_activity: an event does not fit (%)', sqlerrm using errcode = '22023';
  end;
  get diagnostics v_kept = row_count;
  return v_kept;
end;
$$;

revoke execute on function public.activity_limits() from public;
revoke execute on function public.record_activity(jsonb) from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.activity_limits() from anon, authenticated;
    revoke execute on function public.record_activity(jsonb) from anon;
    grant execute on function public.record_activity(jsonb) to authenticated;
  end if;
end $$;

-- 3. The download, with activity_events (otherwise as in …_blocked_emails.sql) ---------------------------------

create or replace function public.export_my_data()
returns json
language plpgsql
stable
security definer
set search_path = ''
set statement_timeout = '30s'
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
begin
  if v_user is null or not public.token_session_open() then
    raise exception 'session_closed' using errcode = '28000';
  end if;
  select lower(trim(u.email)) into v_email from auth.users u where u.id = v_user;
  return json_build_object(
    'site', 'El Quinto Ventrículo',
    'format', 1,
    'exported_at', now(),
    'user_id', v_user,
    'account', (select json_build_object(
                  'email', u.email,
                  'created_at', u.created_at,
                  'last_sign_in_at', u.last_sign_in_at,
                  'google', u.raw_user_meta_data)
                  from auth.users u where u.id = v_user),
    'identities', coalesce((select json_agg(json_build_object(
                    'provider', i.provider,
                    'email', i.email,
                    'data', i.identity_data,
                    'created_at', i.created_at,
                    'last_sign_in_at', i.last_sign_in_at) order by i.created_at)
                    from auth.identities i where i.user_id = v_user), '[]'::json),
    'sessions', coalesce((select json_agg(json_build_object(
                  'created_at', s.created_at,
                  'updated_at', s.updated_at,
                  'refreshed_at', s.refreshed_at,
                  'not_after', s.not_after,
                  'user_agent', s.user_agent,
                  'ip', s.ip) order by s.created_at)
                  from auth.sessions s where s.user_id = v_user), '[]'::json),
    'tables', json_build_object(
      'profiles', coalesce((select json_agg(t) from public.profiles t where t.id = v_user), '[]'::json),
      'invited_emails', coalesce((select json_agg(t) from public.invited_emails t where t.email = v_email), '[]'::json),
      'admin_emails', coalesce((select json_agg(t) from public.admin_emails t where t.email = v_email), '[]'::json),
      'legal_acceptances', coalesce((select json_agg(t order by t.accepted_at)
        from public.legal_acceptances t where t.user_id = v_user), '[]'::json),
      'account_deletions', coalesce((select json_agg(t) from public.account_deletions t where t.user_id = v_user), '[]'::json),
      'study_preferences', coalesce((select json_agg(t) from public.study_preferences t where t.user_id = v_user), '[]'::json),
      'user_presets', coalesce((select json_agg(t order by t.created_at)
        from public.user_presets t where t.user_id = v_user), '[]'::json),
      'deck_settings', coalesce((select json_agg(t order by t.deck_id)
        from public.deck_settings t where t.user_id = v_user), '[]'::json),
      'deck_activations', coalesce((select json_agg(t order by t.deck_id)
        from public.deck_activations t where t.user_id = v_user), '[]'::json),
      'assessment_settings', coalesce((select json_agg(t order by t.deck_id)
        from public.assessment_settings t where t.user_id = v_user), '[]'::json),
      'card_states', coalesce((select json_agg(t order by t.note_guid, t.ord)
        from public.card_states t where t.user_id = v_user), '[]'::json),
      'card_sync', coalesce((select json_agg(t) from public.card_sync t where t.user_id = v_user), '[]'::json),
      'review_log', coalesce((select json_agg(t order by t.id)
        from public.review_log t where t.user_id = v_user), '[]'::json),
      'review_undo', coalesce((select json_agg(t order by t.log_id)
        from public.review_undo t where t.user_id = v_user), '[]'::json),
      'study_days', coalesce((select json_agg(t order by t.day, t.deck_id)
        from public.study_days t where t.user_id = v_user), '[]'::json),
      'quiz_rounds', coalesce((select json_agg(t order by t.started_at)
        from public.quiz_rounds t where t.user_id = v_user), '[]'::json),
      'quiz_answers', coalesce((select json_agg(t order by t.answered_at, t.position)
        from public.quiz_answers t where t.user_id = v_user), '[]'::json),
      'quiz_progress', coalesce((select json_agg(t order by t.quiz_id, t.section_id)
        from public.quiz_progress t where t.user_id = v_user), '[]'::json),
      'readings', coalesce((select json_agg(t order by t.note_id)
        from public.readings t where t.user_id = v_user), '[]'::json),
      'content_reports', coalesce((select json_agg(json_build_object(
          'id', t.id, 'target_kind', t.target_kind, 'target_id', t.target_id, 'target_code', t.target_code,
          'target_version', t.target_version, 'location', t.location, 'category', t.category, 'comment', t.comment,
          'created_at', t.created_at,
          'resolution', (select json_build_object('status', x.status, 'note', x.public_note,
                                                  'fixed_version', x.fixed_version, 'resolved_at', x.resolved_at)
                           from public.report_resolutions x where x.id = t.resolution_id))
          order by t.created_at)
        from public.content_reports t where t.user_id = v_user), '[]'::json),
      'report_blocks', coalesce((select json_agg(t) from public.report_blocks t where t.user_id = v_user), '[]'::json),
      'user_quotas', coalesce((select json_agg(t) from public.user_quotas t where t.user_id = v_user), '[]'::json),
      'news_reads', coalesce((select json_agg(t) from public.news_reads t where t.user_id = v_user), '[]'::json),
      'blocked_emails', coalesce((select json_agg(t) from public.blocked_emails t where t.email = v_email), '[]'::json),
      'activity_events', coalesce((select json_agg(t order by t.id)
        from public.activity_events t where t.user_id = v_user), '[]'::json)));
end;
$$;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
