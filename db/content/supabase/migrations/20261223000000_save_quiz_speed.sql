-- save_quiz() saves a big test in time that grows with its questions, not with their square.
--
-- The insert numbered the questions with row_number(), and Postgres read section_id and group_id after that sort, so
-- every row carried its whole section and its whole group. Measured in Supabase contenido with the 614 questions of
-- a test: 4.3 s and 90 MB on disk for that query, 33 ms with the ids read before the sort. A test of 747 questions
-- went over PostgREST's 8 s and could not be imported. Only the insert changes; the rows are the same.

create or replace function public.save_quiz(q jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  previous text;
begin
  select hash into previous from public.quizzes where id = q ->> 'id';
  if previous is not distinct from q ->> 'hash' then
    return false;
  end if;
  insert into public.quizzes as p
    (id, slug, course_id, assessment_id, title, position, question_count, section_count, document, hash,
     updated_at)
  values (
    q ->> 'id', q ->> 'slug', q ->> 'courseId', q ->> 'assessmentId', q ->> 'title',
    (q ->> 'position')::integer, (q ->> 'questionCount')::integer, (q ->> 'sectionCount')::integer,
    jsonb_build_object(
      'kicker', q -> 'kicker', 'heading', q -> 'heading', 'footer', q -> 'footer', 'theme', q -> 'theme',
      'sections', (
        select jsonb_agg(
                 (s.value - 'groups') || jsonb_build_object('groups', (
                   select jsonb_agg(
                            (g.value - 'questions')
                              || jsonb_build_object('questionCount', jsonb_array_length(g.value -> 'questions'))
                            order by g.ordinality)
                     from jsonb_array_elements(s.value -> 'groups') with ordinality as g))
               order by s.ordinality)
          from jsonb_array_elements(q -> 'sections') with ordinality as s)),
    q ->> 'hash', now())
  on conflict (id) do update set
    slug = excluded.slug, course_id = excluded.course_id, assessment_id = excluded.assessment_id,
    title = excluded.title, position = excluded.position, question_count = excluded.question_count,
    section_count = excluded.section_count, document = excluded.document, hash = excluded.hash,
    updated_at = now();
  delete from public.quiz_questions where quiz_id = q ->> 'id';
  -- Materialized: the ids are read here, before the sort. Without it the sort carries each question's whole section.
  with x as materialized (
    select s.value ->> 'id' as section_id, g.value ->> 'id' as group_id, qu.value as question,
           s.ordinality as si, g.ordinality as gi, qu.ordinality as qi
      from jsonb_array_elements(q -> 'sections') with ordinality as s
      cross join lateral jsonb_array_elements(s.value -> 'groups') with ordinality as g
      cross join lateral jsonb_array_elements(g.value -> 'questions') with ordinality as qu
  )
  insert into public.quiz_questions (quiz_id, id, section_id, group_id, position, document)
  select q ->> 'id', x.question ->> 'id', x.section_id, x.group_id,
         (row_number() over (order by x.si, x.gi, x.qi) - 1)::integer, x.question
    from x;
  return true;
end;
$$;

select public.rebuild_draft();
