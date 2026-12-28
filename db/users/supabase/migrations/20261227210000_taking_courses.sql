-- What a student is taking in their career (the curriculum) apart from what they study on the site («Tus ramos»): a
-- course already passed can be studied again.
--   * study_preferences.taking_courses: null until the first change, while the page works it out from the other lists.
--   * A course is still in one of the added and the removed ones at most. The completed ones no longer touch them; they
--     only leave the taken ones, so a page that has not seen that a course was completed does not undo it.
alter table public.study_preferences
  add column taking_courses text[]
    check (cardinality(taking_courses) <= 100
           and array_position(taking_courses, null) is null
           and array_to_string(taking_courses, ',') ~ '^([a-z0-9]+(-[a-z0-9]+)*(,[a-z0-9]+(-[a-z0-9]+)*)*)?$'
           and cardinality(string_to_array(array_to_string(taking_courses, ','), ',')) = cardinality(taking_courses)
           and octet_length(array_to_string(taking_courses, ',')) <= 4000);

CREATE OR REPLACE FUNCTION public.save_study_preferences(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.study_preferences;
  -- Each of these lists and the one a course cannot be in at the same time.
  other_list constant jsonb := '{"addedCourses": "removedCourses", "removedCourses": "addedCourses"}';
  list_name text;
  other text;
  moved jsonb;
  lists jsonb := '{}';
begin
  if not public.is_allowed_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 16384 then
    raise exception 'too_large' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_object_keys(p) k
     where k not in ('timeZone', 'dayStartsAt', 'learnAheadMinutes', 'newCardsIgnoreReviewLimit',
                     'applyAllParentLimits', 'fullAnki', 'fourButtons', 'showAnswerTimer', 'welcomeSeen',
                     'semester', 'addedCourses', 'removedCourses', 'completedCourses', 'takingCourses',
                     'dismissed')) then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  -- A list given as a whole array would otherwise be ignored without a word: it is refused.
  if exists (
    select from unnest(array['addedCourses', 'removedCourses', 'completedCourses', 'takingCourses', 'dismissed']) k
     where p ? k and (jsonb_typeof(p -> k) <> 'object'
                      or jsonb_typeof(p -> k -> 'add') is distinct from 'array'
                      or jsonb_typeof(p -> k -> 'remove') is distinct from 'array')) then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  -- Each list also loses what its other one gains; a course added to both at once is refused.
  for list_name, other in select key, value from jsonb_each_text(other_list) loop
    moved := coalesce((select jsonb_agg(e) from jsonb_array_elements(p -> other -> 'add') e where e <> 'null'::jsonb), '[]');
    if exists (select from jsonb_array_elements(p -> list_name -> 'add') e where moved @> jsonb_build_array(e)) then
      raise exception 'invalid_preferences' using errcode = '22023';
    end if;
    if p ? list_name or moved <> '[]'::jsonb then
      lists := lists || jsonb_build_object(list_name, jsonb_build_object(
        'add', coalesce(p -> list_name -> 'add', '[]'),
        'remove', coalesce(p -> list_name -> 'remove', '[]') || moved));
    end if;
  end loop;
  insert into public.study_preferences (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  -- One statement over the locked row: a list merges with what is stored at that moment.
  update public.study_preferences s set
    time_zone = case when p ? 'timeZone' then p ->> 'timeZone' else s.time_zone end,
    day_starts_at = case when p ? 'dayStartsAt' then (p ->> 'dayStartsAt')::smallint else s.day_starts_at end,
    learn_ahead_minutes =
      case when p ? 'learnAheadMinutes' then (p ->> 'learnAheadMinutes')::smallint else s.learn_ahead_minutes end,
    new_cards_ignore_review_limit = case when p ? 'newCardsIgnoreReviewLimit'
      then (p ->> 'newCardsIgnoreReviewLimit')::boolean else s.new_cards_ignore_review_limit end,
    apply_all_parent_limits = case when p ? 'applyAllParentLimits'
      then (p ->> 'applyAllParentLimits')::boolean else s.apply_all_parent_limits end,
    full_anki = case when p ? 'fullAnki' then (p ->> 'fullAnki')::boolean else s.full_anki end,
    four_buttons = case when p ? 'fourButtons' then (p ->> 'fourButtons')::boolean else s.four_buttons end,
    show_answer_timer =
      case when p ? 'showAnswerTimer' then (p ->> 'showAnswerTimer')::boolean else s.show_answer_timer end,
    welcome_seen = case when p ? 'welcomeSeen' then (p ->> 'welcomeSeen')::boolean else s.welcome_seen end,
    semester = case when p ? 'semester' then (p ->> 'semester')::smallint else s.semester end,
    added_courses = public.patch_text_list(s.added_courses, lists -> 'addedCourses', 100),
    removed_courses = public.patch_text_list(s.removed_courses, lists -> 'removedCourses', 100),
    completed_courses = public.patch_text_list(s.completed_courses, p -> 'completedCourses', 100),
    taking_courses = case when p ? 'takingCourses' or s.taking_courses is not null
      then (select coalesce(array_agg(t.x order by t.i), '{}')
              from unnest(public.patch_text_list(coalesce(s.taking_courses, '{}'), p -> 'takingCourses', 100))
                   with ordinality as t(x, i)
             where t.x <> all (public.patch_text_list(s.completed_courses, p -> 'completedCourses', 100))) end,
    dismissed = public.patch_text_list(s.dismissed, p -> 'dismissed', 50),
    updated_at = now()
  where s.user_id = auth.uid()
  returning * into r;
  return jsonb_build_object(
    'timeZone', r.time_zone, 'dayStartsAt', r.day_starts_at, 'learnAheadMinutes', r.learn_ahead_minutes,
    'newCardsIgnoreReviewLimit', r.new_cards_ignore_review_limit, 'applyAllParentLimits', r.apply_all_parent_limits,
    'fullAnki', r.full_anki, 'fourButtons', r.four_buttons, 'showAnswerTimer', r.show_answer_timer,
    'welcomeSeen', r.welcome_seen, 'semester', r.semester,
    'addedCourses', to_jsonb(r.added_courses), 'removedCourses', to_jsonb(r.removed_courses),
    'completedCourses', to_jsonb(r.completed_courses),
    'takingCourses', to_jsonb(r.taking_courses), 'dismissed', to_jsonb(r.dismissed));
end;
$function$;
