-- QV-F013, finding A-01 of the AWS migration audit: every answer purged the student's undo rows older than 48 hours,
-- and the index for that purge was left invalid during the 16-12 incident, so each purge walked all of the student's
-- undo rows (~1,000 for the busiest ones; 105 M tuples read since 31-10). Now:
--   * the index on (user_id, created_at) is rebuilt valid;
--   * lock_user_study() only takes the lock: the purge runs once a night for everyone (it also reaches students who
--     stopped studying, whose old rows were never purged);
--   * undo_last_review() ignores undo rows older than 48 hours by itself, so undo still reaches 48 hours back and no
--     more, as before.

-- 1. The index -----------------------------------------------------------------------------------------------------

drop index if exists public.review_undo_user_created;
create index review_undo_user_created on public.review_undo (user_id, created_at);

-- 2. The lock, without the purge -------------------------------------------------------------------------------------

create or replace function public.lock_user_study()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('study:' || auth.uid()::text, 0));
end;
$$;

-- 3. Undo, only within 48 hours ---------------------------------------------------------------------------------------

create or replace function public.undo_last_review(expected jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_action uuid;
  main public.review_log;
  entry record;
begin
  if not public.is_allowed_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if expected is not null and (jsonb_typeof(expected) <> 'object' or octet_length(expected::text) > 1024) then
    raise exception 'invalid_undo' using errcode = '22023';
  end if;
  perform public.lock_user_study();
  select u.action_id into last_action from public.review_undo u
   where u.user_id = auth.uid() and u.created_at >= now() - interval '48 hours'
   order by u.log_id desc limit 1;
  if last_action is null then
    if expected is not null then
      raise exception 'undo_refused' using errcode = 'P0001';
    end if;
    return null;
  end if;
  select l.* into main from public.review_log l
    join public.review_undo u on u.log_id = l.id
   where u.user_id = auth.uid() and u.action_id = last_action order by l.id limit 1;
  -- Compared as text: a malformed value is a refusal, not a cast error.
  if expected is not null and (
       (expected ? 'actionId' and expected ->> 'actionId' is distinct from last_action::text)
       or expected ->> 'action' is distinct from main.action
       or expected ->> 'noteGuid' is distinct from main.note_guid
       or expected ->> 'ord' is distinct from main.ord::text) then
    raise exception 'undo_refused' using errcode = 'P0001';
  end if;
  for entry in
    select u.state_before, l.note_guid, l.ord from public.review_undo u
      join public.review_log l on l.id = u.log_id
     where u.user_id = auth.uid() and u.action_id = last_action order by u.log_id desc
  loop
    if entry.state_before is null then
      delete from public.card_states
       where user_id = auth.uid() and note_guid = entry.note_guid and ord = entry.ord;
    else
      -- The row goes back as the user's own (an undo row the user wrote by hand cannot point elsewhere).
      insert into public.card_states as c
      select * from jsonb_populate_record(
        null::public.card_states, entry.state_before || jsonb_build_object('user_id', auth.uid()))
      on conflict (user_id, note_guid, ord) do update set
        phase = excluded.phase, interday = excluded.interday,
        remaining_steps = excluded.remaining_steps, due = excluded.due, interval = excluded.interval,
        stability = excluded.stability, difficulty = excluded.difficulty, reps = excluded.reps,
        lapses = excluded.lapses, last_review = excluded.last_review, flag = excluded.flag,
        suspended = excluded.suspended, buried_until = excluded.buried_until, leech = excluded.leech,
        updated_at = excluded.updated_at;
    end if;
  end loop;
  delete from public.review_log l
   using public.review_undo u
   where u.log_id = l.id and u.user_id = auth.uid() and u.action_id = last_action and l.user_id = auth.uid();
  return jsonb_build_object(
    'action', main.action, 'noteGuid', main.note_guid, 'ord', main.ord, 'deckId', main.deck_id,
    'rating', main.rating);
end;
$$;

-- 4. The nightly purge -------------------------------------------------------------------------------------------------

create function public.purge_old_undo()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.review_undo where created_at < now() - interval '48 hours';
$$;

revoke execute on function public.purge_old_undo() from public, anon, authenticated;

-- At 07:27 UTC (04:27 in Santiago in summer, 03:27 in winter). PGlite has no pg_cron (the tests call it by hand).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('purge-old-undo', '27 7 * * *', 'select public.purge_old_undo()');
  end if;
end $$;

-- The rows already past 48 hours go now.
select public.purge_old_undo();
