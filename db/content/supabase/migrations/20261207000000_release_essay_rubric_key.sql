-- The review of a publication says «Cambia la clave» when an essay's rubric changes, not only its model answer.
--
-- An essay question (`kind` «essay») is corrected with its criteria, each with its points, and has a worth of its own.
-- release_question_class() already calls any change of them «answer» (its answer version goes up and the old answers
-- stop counting), but release_question_changes() set `key_changed` only when `correct` or the text of `answer` moved:
-- a rubric with other points or other criteria went through the review as if its key were the same. Now `key_changed`
-- is also true when the worth (`points`) or the text of the criteria (ids, parts, texts and points, in their order)
-- changes. Only this function changes, with the same signature and grants.

CREATE OR REPLACE FUNCTION public.release_question_changes()
 RETURNS TABLE(quiz_id text, id text, op text, classification text, key_changed boolean, moved boolean, assessment text, section_before text, section_after text, group_before text, group_after text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(d.quiz_id, p.quiz_id), coalesce(d.id, p.id),
         case when p.id is null then 'added' when d.id is null then 'removed'
              when p.document is distinct from d.document then 'changed' else 'moved' end,
         case when p.id is not null and d.id is not null and p.document is distinct from d.document
              then public.release_question_class(p.document, d.document) end,
         (p.id is not null and d.id is not null
          and ((p.document -> 'correct') is distinct from (d.document -> 'correct')
               or public.release_json_text(p.document -> 'answer')
                  is distinct from public.release_json_text(d.document -> 'answer')
               or (p.document -> 'points') is distinct from (d.document -> 'points')
               or public.release_json_text(p.document -> 'criteria')
                  is distinct from public.release_json_text(d.document -> 'criteria'))),
         (p.id is not null and d.id is not null
          and (p.section_id is distinct from d.section_id or p.group_id is distinct from d.group_id)),
         coalesce(dq.assessment_id, pq.assessment_id),
         p.section_id, d.section_id, p.group_id, d.group_id
    from draft.quiz_questions d
    full join public.quiz_questions p on p.quiz_id = d.quiz_id and p.id = d.id
    left join draft.quizzes dq on dq.id = d.quiz_id
    left join public.quizzes pq on pq.id = p.quiz_id
   where p.id is null or d.id is null or p.document is distinct from d.document
      or p.section_id is distinct from d.section_id or p.group_id is distinct from d.group_id;
$function$;

select public.rebuild_draft();
