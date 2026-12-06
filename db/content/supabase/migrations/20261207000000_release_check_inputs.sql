-- release_check_inputs(): the draft's new texts and new images for the review list, all of them in one call.
--
-- The panel used to read them page by page with release_texts() (500 a page) and release_media() (40 a page), and each
-- page compared the whole draft with what is published again: with a whole assessment in the draft, tens or hundreds
-- of calls that each read every table. This one compares once and answers everything; the Worker runs the checks.
-- It returns the same texts and keys, in the same order, as all the pages of those two put together, which stay for a
-- Worker that does not know this function yet.

create function public.release_check_inputs()
returns jsonb
language sql
stable security definer
set search_path = ''
set statement_timeout = '55s'
as $$
  with articles as materialized (
    select a.id from public.release_article_changes() a where a.op <> 'removed'
  ), questions as materialized (
    select x.quiz_id, x.id, x.assessment from public.release_question_changes() x where x.op in ('added', 'changed')
  ), texts as (
    select 'article' as kind, 'a:' || n.id || '#' as key, n.assessment_id as assessment, n.title as label,
           public.release_text(concat_ws(' · ', n.title, n.subtitle,
                                         (select string_agg(s, ' · ') from jsonb_array_elements_text(
                                            coalesce(n.document -> 'sources', '[]'::jsonb)) as s))) as text
      from draft.notes n
     where n.id in (select a.id from articles a)
    union all
    select 'article', 'a:' || s.note_id || '#' || lpad(s.position::text, 5, '0'), n.assessment_id,
           n.title || ' › ' || s.title, public.release_text(s.title || ' · ' || s.body)
      from draft.note_sections s join draft.notes n on n.id = s.note_id
     where s.note_id in (select a.id from articles a)
    union all
    select 'quiz', 'q:' || z.id, z.assessment_id, z.title,
           public.release_json_text(jsonb_build_object('title', z.title, 'document', z.document - 'theme'))
      from draft.quizzes z
     where z.id in (select dq.id from draft.quizzes dq left join public.quizzes pq on pq.id = dq.id
                     where pq.hash is distinct from dq.hash)
    union all
    select 'question', 'q:' || q.quiz_id || '/' || q.id, x.assessment, q.id,
           public.release_json_text(q.document - 'figures' - 'id' - 'kind' - 'correct' - 'fixedOrder'
                                    - 'figureBeside')
      from draft.quiz_questions q
      join questions x on x.quiz_id = q.quiz_id and x.id = q.id
  ), new_notes as (
    select dn.id, pn.id is not null as had from draft.notes dn left join public.notes pn on pn.id = dn.id
     where pn.hash is distinct from dn.hash
  ), new_anki as (
    select dn.guid, pn.guid is not null as had from draft.anki_notes dn
      left join public.anki_notes pn on pn.guid = dn.guid
     where pn.hash is distinct from dn.hash
  ), new_questions as (
    select dq.quiz_id, dq.id, pq.id is not null as had from draft.quiz_questions dq
      left join public.quiz_questions pq on pq.quiz_id = dq.quiz_id and pq.id = dq.id
     where pq.document is distinct from dq.document
  ), refs as (
    -- what the draft side uses
    select (regexp_matches(dn.document ->> 'html', 'data-media="([^"]+)"', 'g'))[1] as k
      from draft.notes dn
     where dn.id in (select x.id from new_notes x)
    union
    select (regexp_matches(c.front_html || ' ' || c.back_html, 'data-media="([^"]+)"', 'g'))[1]
      from draft.anki_cards c
     where c.note_guid in (select x.guid from new_anki x)
    union
    select (regexp_matches(q.document::text, '"media": ?"([^"]+)"', 'g'))[1]
      from draft.quiz_questions q
     where (q.quiz_id, q.id) in (select x.quiz_id, x.id from new_questions x)
  ), had as (
    -- what the published version of the same pieces used (already in the store)
    select (regexp_matches(pn.document ->> 'html', 'data-media="([^"]+)"', 'g'))[1] as k
      from public.notes pn
     where pn.id in (select x.id from new_notes x where x.had)
    union
    select (regexp_matches(c.front_html || ' ' || c.back_html, 'data-media="([^"]+)"', 'g'))[1]
      from public.anki_cards c
     where c.note_guid in (select x.guid from new_anki x where x.had)
    union
    select (regexp_matches(q.document::text, '"media": ?"([^"]+)"', 'g'))[1]
      from public.quiz_questions q
     where (q.quiz_id, q.id) in (select x.quiz_id, x.id from new_questions x where x.had)
  ), fresh as (
    select k from refs except select k from had
  )
  select jsonb_build_object(
    'texts', coalesce((select jsonb_agg(jsonb_build_object('kind', t.kind, 'key', t.key, 'assessmentId', t.assessment,
                                                           'label', t.label, 'text', t.text) order by t.key)
                         from texts t), '[]'::jsonb),
    'media', coalesce((select jsonb_agg(f.k order by f.k) from fresh f), '[]'::jsonb));
$$;

revoke all on function public.release_check_inputs() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on function public.release_check_inputs() from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.release_check_inputs() to service_role;
  end if;
end $$;

insert into public.draft_exclusions (kind, name, reason) values
  ('function', 'release_check_inputs', 'Review tool: reads the draft.');

notify pgrst, 'reload schema';

select public.rebuild_draft();
