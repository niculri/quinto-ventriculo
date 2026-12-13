-- The courses a student marked as completed in «Tus ramos», kept apart from those taken out of it.
--
--   * study_preferences.completed_courses: catalog course ids, checked as added_courses and removed_courses are.
--   * save_study_preferences(p) takes and gives back `completedCourses`, a list patch like the other two. What a patch
--     adds to one of the three course lists leaves the other two, so a course is in one of them at most, also when a
--     page that does not know this list adds or takes out a completed course; a course added to two of them at once is
--     refused.
--
-- Additive: a page of before neither sends nor reads the new key, and the function keeps its privileges.

alter table public.study_preferences
  add column completed_courses text[] not null default '{}'
    check (cardinality(completed_courses) <= 100
           and array_position(completed_courses, null) is null
           and array_to_string(completed_courses, ',') ~ '^([a-z0-9]+(-[a-z0-9]+)*(,[a-z0-9]+(-[a-z0-9]+)*)*)?$'
           and cardinality(string_to_array(array_to_string(completed_courses, ','), ',')) = cardinality(completed_courses)
           and octet_length(array_to_string(completed_courses, ',')) <= 4000);

create or replace function public.save_study_preferences(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.study_preferences;
  course_lists constant text[] := array['addedCourses', 'removedCourses', 'completedCourses'];
  list_name text;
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
                     'semester', 'addedCourses', 'removedCourses', 'completedCourses', 'dismissed')) then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  -- A list given as a whole array would otherwise be ignored without a word: it is refused.
  if exists (
    select from unnest(array['addedCourses', 'removedCourses', 'completedCourses', 'dismissed']) k
     where p ? k and (jsonb_typeof(p -> k) <> 'object'
                      or jsonb_typeof(p -> k -> 'add') is distinct from 'array'
                      or jsonb_typeof(p -> k -> 'remove') is distinct from 'array')) then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  if exists (
    select from unnest(course_lists) l, jsonb_array_elements_text(p -> l -> 'add') e
     where e is not null
     group by e
    having count(distinct l) > 1) then
    raise exception 'invalid_preferences' using errcode = '22023';
  end if;
  -- Each course list also loses what the others gain (its own additions still win over that).
  moved := coalesce((select jsonb_agg(e) from unnest(course_lists) l, jsonb_array_elements(p -> l -> 'add') e
                      where e <> 'null'::jsonb), '[]');
  foreach list_name in array course_lists loop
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
    completed_courses = public.patch_text_list(s.completed_courses, lists -> 'completedCourses', 100),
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
    'completedCourses', to_jsonb(r.completed_courses), 'dismissed', to_jsonb(r.dismissed));
end;
$$;
