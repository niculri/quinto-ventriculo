-- Plan «tests-c3-anatomia-2», points 8 and 13: what a student knows of each question of a test, and the version of
-- the question each answer was given to.
--
-- save_quiz_progress() writes `question_version` (the column was there and stayed empty) when the answer brings
-- `questionVersion`; the gymkana does not send it and its answers keep it empty. The rest of the function is the same.
--
-- quiz_question_status(p_quiz_id) gives, for each question of the test the caller answered and each version of it they
-- answered (null: before the versions were saved), [question, version, attempts, first right, last right, ever
-- wrong]. A section's history in the web reads at most 1 000 answers, too few for a test of hundreds of questions;
-- this is one small row per question. Which versions count is decided by the web, which gets each question's current
-- answer version with the question (the content database's): this one does not know it. It runs with the caller's
-- rights, so quiz_answers' policy leaves only their own rows, and only while they are allowed in; first and last go
-- by the moment of the answer, then the round and the place, as the history orders them.
--
-- Additive: an older web sends no `questionVersion` and does not call the new function.

CREATE OR REPLACE FUNCTION public.save_quiz_progress(p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := auth.uid();
  quiz text := p ->> 'quizId';
  section text := p ->> 'sectionId';
  info jsonb := p -> 'roundInfo';
  ans jsonb := p -> 'answer';
  new_round jsonb := case when jsonb_typeof(p -> 'round') = 'object' then p -> 'round' end;
  previous_id uuid;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.is_allowed_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if octet_length(p::text) > 1100000 then
    raise exception 'too_large' using errcode = '22023';
  end if;

  select (round ->> 'id')::uuid into previous_id
    from public.quiz_progress
   where user_id = me and quiz_id = quiz and section_id = section
   for update;

  if info is not null then
    insert into public.quiz_rounds
      (id, user_id, quiz_id, section_id, origin, question_count, shuffled, shuffle_options, started_at)
    values ((info ->> 'id')::uuid, me, quiz, section, info ->> 'origin', (info ->> 'questionCount')::integer,
            (info ->> 'shuffled')::boolean, (info ->> 'shuffleOptions')::boolean,
            (info ->> 'startedAt')::timestamptz)
    on conflict (user_id, id) do nothing;
  end if;

  if ans is not null then
    insert into public.quiz_answers
      (user_id, round_id, quiz_id, section_id, question_id, position, chosen, correct, answered_at, question_version)
    values (me, (ans ->> 'roundId')::uuid, quiz, section, ans ->> 'questionId', (ans ->> 'position')::integer,
            (ans ->> 'chosen')::smallint, (ans ->> 'correct')::boolean,
            coalesce((ans ->> 'answeredAt')::timestamptz, now()), (ans ->> 'questionVersion')::smallint)
    on conflict (user_id, round_id, position) do nothing;
    update public.quiz_rounds r set
      answered = c.answered, correct = c.correct, updated_at = now()
      from (select count(*)::integer as answered, (count(*) filter (where a.correct))::integer as correct
              from public.quiz_answers a
             where a.user_id = me and a.round_id = (ans ->> 'roundId')::uuid) c
     where r.user_id = me and r.id = (ans ->> 'roundId')::uuid;
  end if;

  if info is not null and (info ->> 'finished')::boolean then
    update public.quiz_rounds set status = 'finished', finished_at = coalesce(finished_at, now()),
           updated_at = now()
     where user_id = me and id = (info ->> 'id')::uuid and status <> 'finished';
  end if;

  -- The round that was in the section, replaced or discarded before finishing.
  if previous_id is not null and previous_id is distinct from (new_round ->> 'id')::uuid then
    update public.quiz_rounds set status = 'abandoned', updated_at = now()
     where user_id = me and id = previous_id and status = 'active';
  end if;

  insert into public.quiz_progress as qp (user_id, quiz_id, section_id, preferences, round, updated_at)
  values (me, quiz, section, coalesce(p -> 'preferences', '{}'::jsonb), new_round, now())
  on conflict (user_id, quiz_id, section_id) do update set
    preferences = coalesce(p -> 'preferences', qp.preferences),
    round = excluded.round,
    updated_at = now();
end;
$function$;

create function public.quiz_question_status(p_quiz_id text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_array(s.question_id, s.question_version, s.attempts, s.first_correct,
                                              s.last_correct, s.ever_wrong)
                            order by s.question_id collate "C", s.question_version nulls first), '[]'::jsonb)
    from (
      select a.question_id, a.question_version,
             count(*)::integer as attempts,
             (array_agg(a.correct order by a.answered_at, a.round_id, a.position))[1] as first_correct,
             (array_agg(a.correct order by a.answered_at desc, a.round_id desc, a.position desc))[1] as last_correct,
             bool_or(not a.correct) as ever_wrong
        from public.quiz_answers a
       where a.user_id = (select auth.uid()) and a.quiz_id = p_quiz_id
       group by a.question_id, a.question_version
    ) s;
$$;

grant execute on function public.quiz_question_status(text) to authenticated;
