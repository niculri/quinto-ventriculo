-- A test that leaves the site and returns keeps the answers it had: each question goes on from how it last was, also when
-- it is not there at the moment.
create table publishing.last_questions (
  quiz_id text not null,
  id text not null,
  document jsonb not null,
  version integer not null,
  answer_version integer not null,
  primary key (quiz_id, id)
);
alter table publishing.last_questions enable row level security;

create or replace function publishing.keep_question_versions(of_quiz text) returns void
language sql set search_path = '' as $$
  insert into public.release_versions as h (kind, key, version)
  select 'question', q.quiz_id || '/' || q.id, q.version from public.quiz_questions q where q.quiz_id = of_quiz
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version);
  insert into publishing.last_questions as l (quiz_id, id, document, version, answer_version)
  select q.quiz_id, q.id, q.document, q.version, q.answer_version from public.quiz_questions q where q.quiz_id = of_quiz
  on conflict (quiz_id, id) do update
    set document = excluded.document, version = excluded.version, answer_version = excluded.answer_version
  where (l.document, l.version, l.answer_version) is distinct from (excluded.document, excluded.version, excluded.answer_version)
$$;

-- The same question keeps its numbers, one that only changed its explanation keeps the answers it has, and any other
-- starts again above every version it ever had.
create or replace function publishing.write_quiz(doc jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  quiz constant text := doc ->> 'id';
begin
  perform publishing.keep_question_versions(quiz);
  if not public.save_quiz(doc) then return; end if;
  update public.quiz_questions q set version = x.version, answer_version = x.answer_version
    from (
      select n.id,
             case when o.document = n.document then o.version
                  else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as version,
             case when o.document = n.document then o.answer_version
                  when coalesce(h.version, 0) <= o.version
                       and public.release_question_class(o.document, n.document) <> 'answer' then o.answer_version
                  else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as answer_version
        from public.quiz_questions n
        left join publishing.last_questions o on o.quiz_id = quiz and o.id = n.id
        left join public.release_versions h on h.kind = 'question' and h.key = n.quiz_id || '/' || n.id
       where n.quiz_id = quiz) x
   where q.quiz_id = quiz and q.id = x.id;
  perform publishing.keep_question_versions(quiz);
end $$;
