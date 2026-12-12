-- A question of a test may belong to a set (`set` in its document): the questions that go together («responda las
-- próximas dos preguntas») and that a round takes, mixes, filters and skips whole.
--
-- release_question_class(): `set` is neutral, as `unit` is: marking which questions go together, or undoing it,
-- changes neither what each one asks nor its answer, so the answers given before keep counting.
--
-- Additive: the same function with the same signature; until this is applied, a question that gains its set is
-- classified «answer» (its answer version goes up). Ends rebuilding the draft, as every migration of the content.

CREATE OR REPLACE FUNCTION public.release_question_class(old_doc jsonb, new_doc jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  k text;
  neutral text[] := array['explanation', 'optionExplanations', 'origin', 'figureBeside', 'change', 'unit', 'set'];
  b jsonb;
  a jsonb;
  touched boolean := false;
begin
  for k in select x from jsonb_object_keys(old_doc || new_doc) as x loop
    b := old_doc -> k;
    a := new_doc -> k;
    if b is not distinct from a then
      continue;
    end if;
    if k = 'figures' then
      -- A figure's drawing counts as it is; its caption, its width or its signed URL do not.
      b := (select coalesce(jsonb_agg(f - 'caption' - 'displayWidth' - 'src'), '[]'::jsonb)
              from jsonb_array_elements(coalesce(b, '[]'::jsonb)) as f);
      a := (select coalesce(jsonb_agg(f - 'caption' - 'displayWidth' - 'src'), '[]'::jsonb)
              from jsonb_array_elements(coalesce(a, '[]'::jsonb)) as f);
      if b is distinct from a then
        return 'answer';
      end if;
      touched := true;
    elsif k = 'correct' or k = 'kind' then
      return 'answer';
    elsif public.release_json_text(b) is distinct from public.release_json_text(a) then
      if k = any (neutral) then
        touched := true;
      else
        return 'answer';
      end if;
    end if;
  end loop;
  -- Only neutral keys moved, or keys whose text is the same: «no_answer» if a neutral text changed.
  for k in select x from jsonb_object_keys(old_doc || new_doc) as x where x = any (neutral) loop
    if public.release_json_text(old_doc -> k) is distinct from public.release_json_text(new_doc -> k) then
      return 'no_answer';
    end if;
  end loop;
  return case when touched then 'no_answer' else 'format' end;
end;
$function$;

select public.rebuild_draft();
