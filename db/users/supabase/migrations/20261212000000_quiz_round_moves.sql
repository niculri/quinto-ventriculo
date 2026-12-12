-- A practice test round restored with a new id brings its answers along. When the author removes a question from a
-- test, a round left half done restores without it and its later places move, so the web gives it a new id (its
-- answers are kept by place). Until now the answers already given stayed in the old round, which was left abandoned,
-- while the new one counted only what was answered after: its figures and the history came out below the round on
-- screen.
--
-- save_quiz_progress() takes `moved` with the new round's `roundInfo`: the old round's id and, for each answer the
-- round kept, [its place there, its place in the new round]. Each answer moves to its new place (same row, same
-- moment, verdict and question version: nothing is counted twice) only if that place of the new round holds the same
-- question and has no answer yet, and only from a round of the same test and section that is not finished (one
-- finished meanwhile on another device keeps what it counted); the rest stays in the old round. Both rounds' figures
-- are counted again. A step sent again finds nothing left to move. The rest of the function is the same.
--
-- Additive: an older web sends no `moved`, and without this migration the newer web's `moved` is ignored (the answers
-- stay in the old round, as before).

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
  moved jsonb := p -> 'moved';
  previous_id uuid;
  moved_count integer;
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

  if moved is not null and info is not null and jsonb_typeof(moved -> 'positions') = 'array'
     and new_round ->> 'id' = info ->> 'id'
     and (moved ->> 'fromRound')::uuid is distinct from (info ->> 'id')::uuid then
    update public.quiz_answers a
       set round_id = (info ->> 'id')::uuid, position = (m.pair ->> 1)::integer
      from jsonb_array_elements(moved -> 'positions') as m (pair)
     where a.user_id = me and a.round_id = (moved ->> 'fromRound')::uuid
       and a.quiz_id = quiz and a.section_id = section
       and a.position = (m.pair ->> 0)::integer
       and a.question_id = new_round -> 'queue' ->> (m.pair ->> 1)::integer
       and not exists (select from public.quiz_answers b
                        where b.user_id = me and b.round_id = (info ->> 'id')::uuid
                          and b.position = (m.pair ->> 1)::integer)
       and exists (select from public.quiz_rounds o
                    where o.user_id = me and o.id = a.round_id and o.status <> 'finished');
    get diagnostics moved_count = row_count;
    if moved_count > 0 then
      update public.quiz_rounds r set
        answered = (select count(*)::integer from public.quiz_answers a
                     where a.user_id = me and a.round_id = r.id),
        correct = (select (count(*) filter (where a.correct))::integer from public.quiz_answers a
                    where a.user_id = me and a.round_id = r.id),
        updated_at = now()
       where r.user_id = me and r.id in ((info ->> 'id')::uuid, (moved ->> 'fromRound')::uuid);
    end if;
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
