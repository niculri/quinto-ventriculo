-- save_quiz_progress() takes a batch: the web gathers a round's steps and sends them together, so besides `answer` it
-- takes `answers`, a list of answers:
--   * `answer` alone works as before, so a web still cached in a browser goes on saving;
--   * with both, `answer` goes first and then `answers`; at most 50 in all;
--   * each answer's criteria are checked as before, and all of them are inserted by a single statement with the same
--     rule on conflict: an answer saved once is kept, except the verdict a gymkana's writing mode turns around at its
--     station. Two answers at the same place of a round count as they would sent one after the other: the first,
--     or in a gymkana's writing mode the last;
--   * the figures of each round touched are counted once.
-- The signature, the grants and the rest of the function are the same.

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
  given jsonb;
  new_round jsonb := case when jsonb_typeof(p -> 'round') = 'object' then p -> 'round' end;
  moved jsonb := p -> 'moved';
  turns boolean := quiz like 'gymkana-%' and section = 'write';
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
  if p -> 'answers' is not null and jsonb_typeof(p -> 'answers') <> 'array' then
    raise exception 'answers must be a list' using errcode = '22023';
  end if;
  given := case when p -> 'answer' is not null then jsonb_build_array(p -> 'answer') else '[]'::jsonb end
           || coalesce(p -> 'answers', '[]'::jsonb);
  if jsonb_array_length(given) > 50 then
    raise exception 'too_many_answers' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(given) as a (ans)
              where ans -> 'criteria' is not null and (
                    jsonb_typeof(ans -> 'criteria') <> 'array'
                    or exists (select 1 from jsonb_array_elements(ans -> 'criteria') as c
                                where jsonb_typeof(c) <> 'string'))) then
    raise exception 'criteria must be a list of ids' using errcode = '22023';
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

  if jsonb_array_length(given) > 0 then
    insert into public.quiz_answers as qa
      (user_id, round_id, quiz_id, section_id, question_id, position, chosen, correct, answered_at, question_version,
       score, criteria)
    select distinct on ((ans ->> 'roundId')::uuid, (ans ->> 'position')::integer)
           me, (ans ->> 'roundId')::uuid, quiz, section, ans ->> 'questionId', (ans ->> 'position')::integer,
           (ans ->> 'chosen')::smallint, (ans ->> 'correct')::boolean,
           coalesce((ans ->> 'answeredAt')::timestamptz, now()), (ans ->> 'questionVersion')::smallint,
           (ans ->> 'score')::numeric(6,2),
           case when ans -> 'criteria' is not null
                then array(select jsonb_array_elements_text(ans -> 'criteria')) end
      from jsonb_array_elements(given) with ordinality as g (ans, n)
     order by (ans ->> 'roundId')::uuid, (ans ->> 'position')::integer,
              case when turns then -n else n end
    on conflict (user_id, round_id, position) do update set correct = excluded.correct
     where qa.quiz_id like 'gymkana-%' and qa.section_id = 'write'
       and excluded.quiz_id = qa.quiz_id and excluded.section_id = qa.section_id
       and excluded.question_id = qa.question_id
       and excluded.correct is distinct from qa.correct;
    update public.quiz_rounds r set
      answered = c.answered, correct = c.correct, updated_at = now()
      from (select a.round_id, count(*)::integer as answered,
                   (count(*) filter (where a.correct))::integer as correct
              from public.quiz_answers a
             where a.user_id = me
               and a.round_id in (select distinct (g.ans ->> 'roundId')::uuid
                                    from jsonb_array_elements(given) as g (ans))
             group by a.round_id) c
     where r.user_id = me and r.id = c.round_id;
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
