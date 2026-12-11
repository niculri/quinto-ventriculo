-- A verdict of the gymkana's writing mode that the student turns around («Contarla como buena») is kept: the web sends
-- that answer again with its new `correct`, and save_quiz_progress() changes it in the answer already saved. Until
-- now each answer was inserted once (`on conflict do nothing`), so the turn stayed only in the round the section
-- keeps, and the history (totals, priorities, regions, the stations missed most, each round's score) counted it wrong
-- again from the next round on.
--
-- Only an answer of a gymkana's writing mode changes (its test id `gymkana-<deck>`, section `write`), only its
-- `correct`, and only for the same station: a practice test's answers stay as they were first saved, whatever is sent
-- again. The round's figures are counted again from its answers, as after every answer. The rest of the function is
-- the same.
--
-- Additive: an older web never sends an answer twice with another verdict, and without this migration the newer web's
-- second send is ignored as before (the turn is still seen in the round on screen).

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
    insert into public.quiz_answers as qa
      (user_id, round_id, quiz_id, section_id, question_id, position, chosen, correct, answered_at, question_version,
       score, criteria)
    values (me, (ans ->> 'roundId')::uuid, quiz, section, ans ->> 'questionId', (ans ->> 'position')::integer,
            (ans ->> 'chosen')::smallint, (ans ->> 'correct')::boolean,
            coalesce((ans ->> 'answeredAt')::timestamptz, now()), (ans ->> 'questionVersion')::smallint,
            (ans ->> 'score')::numeric(6,2),
            case when ans -> 'criteria' is not null
                 then array(select jsonb_array_elements_text(ans -> 'criteria')) end)
    on conflict (user_id, round_id, position) do update set correct = excluded.correct
     where qa.quiz_id like 'gymkana-%' and qa.section_id = 'write'
       and excluded.quiz_id = qa.quiz_id and excluded.section_id = qa.section_id
       and excluded.question_id = qa.question_id
       and excluded.correct is distinct from qa.correct;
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
