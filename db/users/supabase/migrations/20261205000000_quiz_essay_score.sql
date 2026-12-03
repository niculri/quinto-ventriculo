-- An essay question in a practice test: its answer keeps the criteria the student marked and the points they add up
-- to, never what the student wrote (that stays in their browser until the round ends).
--
-- quiz_answers gets `score` (two decimals, at least 0) and `criteria` (up to 20 ids of the question's rubric, each as
-- the content's pattern: joined with commas they match it, and splitting them again gives as many, so no id hides a
-- comma). Both are empty in any other question, go together, and an essay has nothing chosen. Whether
-- the answer is right (60 % of the question's points) is decided by the web from the question as it is today: this
-- database does not know a question's points, which live in the content database. save_quiz_progress() writes both
-- when the answer brings them; the rest of the function is the same.
--
-- Additive: an older web sends neither, and every reader of quiz_answers (the history, quiz_question_status, the
-- heatmap, the usage board, export_my_data) keeps working; export_my_data gives the two columns with the rest.

alter table public.quiz_answers
  add column score numeric(6,2) check (score >= 0),
  add column criteria text[] check (
    cardinality(criteria) <= 20
    and array_position(criteria, null) is null
    and (cardinality(criteria) = 0
         or (array_to_string(criteria, ',') ~ '^[a-z0-9-]{1,32}(,[a-z0-9-]{1,32})*$'
             and cardinality(string_to_array(array_to_string(criteria, ','), ',')) = cardinality(criteria)))),
  add constraint quiz_answers_essay_together check ((score is null) = (criteria is null)),
  add constraint quiz_answers_essay_not_chosen check (criteria is null or chosen is null);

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
    if ans -> 'criteria' is not null and (
         jsonb_typeof(ans -> 'criteria') <> 'array'
         or exists (select 1 from jsonb_array_elements(ans -> 'criteria') as c where jsonb_typeof(c) <> 'string')) then
      raise exception 'criteria must be a list of ids' using errcode = '22023';
    end if;
    insert into public.quiz_answers
      (user_id, round_id, quiz_id, section_id, question_id, position, chosen, correct, answered_at, question_version,
       score, criteria)
    values (me, (ans ->> 'roundId')::uuid, quiz, section, ans ->> 'questionId', (ans ->> 'position')::integer,
            (ans ->> 'chosen')::smallint, (ans ->> 'correct')::boolean,
            coalesce((ans ->> 'answeredAt')::timestamptz, now()), (ans ->> 'questionVersion')::smallint,
            (ans ->> 'score')::numeric(6,2),
            case when ans -> 'criteria' is not null
                 then array(select jsonb_array_elements_text(ans -> 'criteria')) end)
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
