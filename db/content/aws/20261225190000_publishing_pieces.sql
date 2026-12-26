-- «Publicaciones»: uploading pieces as versions, getting them ready, and writing what the students read when one is published.
-- What is only of the decks is in the next migration.

-- The parts a document is kept in, so that two versions are compared by section or by question. '@…' is what is left.
create function publishing.split(kind text, doc jsonb)
returns table (key text, "position" integer, code text, body jsonb)
language plpgsql stable set search_path = '' as $$
begin
  if kind = 'note' then
    return query
      select '@article', 0, null::text, jsonb_strip_nulls(
        doc - array['sections', 'hash', 'media', 'updatedAt', 'version', 'publishedAt', 'versionAt'])
      union all
      select '#' || (s.v ->> 'anchor')
               || case when s.n > 1 then '~' || s.n else '' end, s.i::integer, null::text, s.v
        from (select v, i, row_number() over (partition by v ->> 'anchor' order by i) as n
                from jsonb_array_elements(doc -> 'sections') with ordinality as x (v, i)) s;
  elsif kind = 'quiz' then
    return query
      with sections as (
        select s.v, s.i from jsonb_array_elements(doc -> 'sections') with ordinality as s (v, i)
      ), groups as (
        select s.i as si, g.i as gi, g.v from sections s,
               jsonb_array_elements(s.v -> 'groups') with ordinality as g (v, i)
      ), questions as (
        select g.si, g.gi, q.i as qi, q.v from groups g,
               jsonb_array_elements(g.v -> 'questions') with ordinality as q (v, i)
      )
      select '@test', 0, null::text,
             (doc - array['hash', 'media', 'updatedAt']) || jsonb_build_object('sections', (
               select jsonb_agg(s.v || jsonb_build_object('groups', (
                        select jsonb_agg(g.v || jsonb_build_object('questions', (
                                 select coalesce(jsonb_agg(q.v -> 'id' order by q.qi), '[]') from questions q
                                  where q.si = g.si and q.gi = g.gi)) order by g.gi)
                          from groups g where g.si = s.i)) order by s.i)
                 from sections s))
      union all
      select q.v ->> 'id', (row_number() over (order by q.si, q.gi, q.qi))::integer, null::text, q.v from questions q;
  elsif kind = 'course' then
    return query
      select '@course', 0, null::text, jsonb_strip_nulls(doc - 'assessments')
      union all
      select a.v ->> 'id', a.i::integer, null::text, jsonb_strip_nulls(a.v)
        from jsonb_array_elements(doc -> 'assessments') with ordinality as a (v, i);
  elsif kind = 'card_design' then
    return query
      select '@design', 0, null::text, doc - array['noteTypes', 'presets']
      union all
      select 'type:' || (t.v ->> 'id'), t.i::integer, null::text, t.v
        from jsonb_array_elements(doc -> 'noteTypes') with ordinality as t (v, i)
      union all
      select 'preset:' || (p.v ->> 'name'), (10000 + p.i)::integer, null::text, p.v
        from jsonb_array_elements(doc -> 'presets') with ordinality as p (v, i);
  elsif kind = 'curriculum' then
    return query
      select '@curriculum', 0, null::text, doc || jsonb_build_object('curriculum', (doc -> 'curriculum') - 'courses')
      union all
      select c.v ->> 'id', c.i::integer, null::text, c.v
        from jsonb_array_elements(doc -> 'curriculum' -> 'courses') with ordinality as c (v, i);
  elsif publishing.is_deck(kind) then
    return query select * from publishing.split_deck(doc);
  else
    raise exception 'unsupported_kind: %', kind using errcode = 'P0422';
  end if;
end $$;

-- The document of a version, whole again (a deck's is not put together: its rows are written from its parts).
create function publishing.document(of_item text, of_version integer) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  k text;
  whole jsonb;
  parts jsonb;
begin
  select i.kind into k from publishing.items i where i.id = of_item;
  select p.body into whole from publishing.version_entries e join publishing.parts p on p.hash = e.hash
   where e.item_id = of_item and e.version = of_version and e.key like '@%';
  if k = 'quiz' then
    select jsonb_object_agg(e.key, p.body) into parts
      from publishing.version_entries e join publishing.parts p on p.hash = e.hash
     where e.item_id = of_item and e.version = of_version and e.key not like '@%';
    return whole || jsonb_build_object(
      'hash', (select v.content_hash from publishing.item_versions v where v.item_id = of_item and v.version = of_version),
      'sections', (
        select jsonb_agg(s.v || jsonb_build_object('groups', (
                 select jsonb_agg(g.v || jsonb_build_object('questions', (
                          select coalesce(jsonb_agg(parts -> q.id order by q.i), '[]')
                            from jsonb_array_elements_text(g.v -> 'questions') with ordinality as q (id, i))) order by g.i)
                   from jsonb_array_elements(s.v -> 'groups') with ordinality as g (v, i))) order by s.i)
          from jsonb_array_elements(whole -> 'sections') with ordinality as s (v, i)));
  end if;
  select coalesce(jsonb_agg(p.body order by e.position), '[]') into parts
    from publishing.version_entries e join publishing.parts p on p.hash = e.hash
   where e.item_id = of_item and e.version = of_version and e.key not like '@%';
  if k = 'course' then return whole || jsonb_build_object('assessments', parts); end if;
  if k = 'curriculum' then return jsonb_set(whole, '{curriculum,courses}', parts); end if;
  if k = 'card_design' then
    return whole || (
      select jsonb_build_object(
               'noteTypes', coalesce(jsonb_agg(p.body order by e.position) filter (where e.key like 'type:%'), '[]'),
               'presets', coalesce(jsonb_agg(p.body order by e.position) filter (where e.key like 'preset:%'), '[]'))
        from publishing.version_entries e join publishing.parts p on p.hash = e.hash
       where e.item_id = of_item and e.version = of_version);
  end if;
  return whole || jsonb_build_object('sections', parts, 'hash', (
    select v.content_hash from publishing.item_versions v where v.item_id = of_item and v.version = of_version));
end $$;

-- Compares a version with what is live and says what changes.
create function publishing.prepare_version(of_item text, of_version integer) returns void
language plpgsql set search_path = '' as $$
declare
  k text;
  live integer;
begin
  select i.kind, i.live_version into k, live from publishing.items i where i.id = of_item for update;
  update publishing.item_versions v set
    base_version = live, step = null, error = null,
    status = case when exists (select from publishing.version_questions q
                                where q.item_id = of_item and q.version = of_version and q.answer is null)
                  then 'needs_answer' else 'ready' end,
    summary = case when publishing.is_deck(k) then publishing.deck_summary(of_item, of_version, live) else (
      select jsonb_build_object(
          'whole', coalesce(bool_or(x.change <> 'same') filter (where x.whole), false),
          'added', count(*) filter (where not x.whole and x.change = 'added'),
          'changed', count(*) filter (where not x.whole and x.change = 'changed'),
          'removed', count(*) filter (where not x.whole and x.change = 'removed'),
          -- Questions whose old answers stop counting.
          'answers', count(*) filter (where k = 'quiz' and not x.whole and x.change = 'changed'
                                      and public.release_question_class(x.before, x.after) = 'answer'))
        from (
          select coalesce(n.key, o.key) like '@%' as whole, op.body as before, np.body as after,
                 case when o.key is null then 'added' when n.key is null then 'removed'
                      when o.hash <> n.hash then 'changed' else 'same' end as change
            from (select * from publishing.version_entries where item_id = of_item and version = of_version) n
            full join (select * from publishing.version_entries where item_id = of_item and version = live) o
              on o.identity = n.identity
            left join publishing.parts np on np.hash = n.hash
            left join publishing.parts op on op.hash = o.hash
        ) x) end,
    warnings = (
      select coalesce(jsonb_agg(jsonb_build_object('kind', 'withdrawn_image', 'image', m.image_hash)), '[]')
        from publishing.version_images m join publishing.withdrawn_images w using (image_hash)
       where m.item_id = of_item and m.version = of_version)
   where v.item_id = of_item and v.version = of_version;
end $$;

-- Keeps a document as the next version of its piece, unless its newest one is the same.
-- p: {kind, document, hash, media, schemaVersion, by}. A course has no hash of its own: it is taken from its parts.
create function publishing.keep_version(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  k constant text := p ->> 'kind';
  doc constant jsonb := p -> 'document';
  item constant text := k || ':' || (doc ->> 'id');
  newest publishing.item_versions%rowtype;
  next integer;
  content text;
begin
  if item is null or coalesce(btrim(p ->> 'by'), '') = '' then
    raise exception 'invalid_piece' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));
  -- (never one that was already there: who calls could have made it)
  drop table if exists pg_temp.new_parts;
  create temp table new_parts
    (key text primary key, "position" integer, code text, body jsonb, hash text) on commit drop;
  insert into pg_temp.new_parts
    select s.key, s.position, s.code, s.body, encode(sha256(convert_to(s.body::text, 'UTF8')), 'hex')
      from publishing.split(k, doc) s;
  content := coalesce(p ->> 'hash', (
    select encode(sha256(convert_to(string_agg(n.key || ' ' || n.hash, ',' order by n.position), 'UTF8')), 'hex')
      from pg_temp.new_parts n));

  select * into newest from publishing.item_versions v where v.item_id = item order by v.version desc limit 1;
  if newest.content_hash = content and newest.schema_version = (p ->> 'schemaVersion')::integer then
    return jsonb_build_object('item', item, 'version', newest.version, 'created', false,
      'status', newest.status, 'summary', newest.summary, 'warnings', newest.warnings);
  end if;
  next := coalesce(newest.version, 0) + 1;

  insert into publishing.items as i (id, kind, course_id, assessment_id, position, title)
  values (item, k, case when k = 'course' then doc ->> 'id' else doc ->> 'courseId' end, doc ->> 'assessmentId',
          (doc ->> 'position')::integer, coalesce(doc ->> 'title', doc ->> 'name'))
  on conflict (id) do update set course_id = excluded.course_id, assessment_id = excluded.assessment_id,
    position = excluded.position, title = excluded.title;
  insert into publishing.item_versions (item_id, version, content_hash, schema_version, uploaded_by)
  values (item, next, content, (p ->> 'schemaVersion')::integer, p ->> 'by');
  insert into publishing.parts (hash, body)
    select distinct on (n.hash) n.hash, n.body from pg_temp.new_parts n on conflict do nothing;
  insert into publishing.version_entries (item_id, version, key, identity, code, position, hash, source_ord, deck_id)
    select item, next, n.key, n.key, n.code, n.position, n.hash,
           case when n.body ? 'deckId' and publishing.is_deck(k) then publishing.ord_of(n.key) end,
           case when publishing.is_deck(k) then n.body ->> 'deckId' end
      from pg_temp.new_parts n;
  if publishing.is_deck(k) then perform publishing.match_notes(item, next); end if;
  insert into publishing.version_images (item_id, version, image_hash)
    select distinct item, next, m from jsonb_array_elements_text(coalesce(p -> 'media', '[]')) as m;
  perform publishing.prepare_version(item, next);
  return (select jsonb_build_object('item', item, 'version', next, 'created', true,
            'status', v.status, 'summary', v.summary, 'warnings', v.warnings)
            from publishing.item_versions v where v.item_id = item and v.version = next);
end $$;

-- The highest version each question of a test has had: one that comes back goes on from it.
create function publishing.keep_question_versions(of_quiz text) returns void
language sql set search_path = '' as $$
  insert into public.release_versions as h (kind, key, version)
  select 'question', q.quiz_id || '/' || q.id, q.version from public.quiz_questions q where q.quiz_id = of_quiz
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version)
$$;

-- As publish_release decides it: the same question keeps its numbers, one that only changed its explanation keeps the
-- answers it has, and any other starts again above every version it ever had.
create function publishing.write_quiz(doc jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  quiz constant text := doc ->> 'id';
begin
  perform publishing.keep_question_versions(quiz);
  drop table if exists pg_temp.old_questions;
  create temp table old_questions
    (id text primary key, document jsonb, version integer, answer_version integer) on commit drop;
  insert into pg_temp.old_questions
    select q.id, q.document, q.version, q.answer_version from public.quiz_questions q where q.quiz_id = quiz;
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
        left join pg_temp.old_questions o on o.id = n.id
        left join public.release_versions h on h.kind = 'question' and h.key = n.quiz_id || '/' || n.id
       where n.quiz_id = quiz) x
   where q.quiz_id = quiz and q.id = x.id;
  perform publishing.keep_question_versions(quiz);
end $$;

-- save_note() gives the next version; one an undone publication already used is not given again.
create function publishing.write_note(doc jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  note constant text := doc ->> 'id';
  was constant integer := (select n.version from public.notes n where n.id = note);
begin
  perform public.save_note(doc);
  update public.notes n set version = h.version + 1
    from public.release_versions h
   where n.id = note and h.kind = 'note' and h.key = note
     and n.version is distinct from was and n.version <= h.version
     and n.version_at = now();
  insert into public.release_versions as h (kind, key, version, published_at)
  select 'note', n.id, n.version, n.published_at from public.notes n where n.id = note and n.version is not null
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version),
    published_at = coalesce(h.published_at, excluded.published_at);
end $$;

-- The assessments it no longer has leave at the end of the publication, when their material is already somewhere else.
create function publishing.write_course(doc jsonb) returns void
language sql set search_path = '' as $$
  select public.save_catalog(jsonb_build_object(
    'semesters', jsonb_build_array(jsonb_build_object('number', doc -> 'semester', 'name', doc -> 'semesterName')),
    'courses', jsonb_build_array(doc),
    'assessments', doc -> 'assessments'))
$$;

create function publishing.drop_left_assessments(of_course text, of_version integer) returns void
language sql set search_path = '' as $$
  delete from public.assessments a where 'course:' || a.course_id = of_course
     and a.id not in (select e.key from publishing.version_entries e
                       where e.item_id = of_course and e.version = of_version)
$$;

-- Publishes, restores or withdraws several pieces, all or none, and what the students read with them.
-- batch: [{id, from, to}], as publish_items.
create function publishing.publish(batch jsonb, by_whom text, why text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  pub bigint;
  x record;
  own text;
  -- The decks go all together: after the courses that come and before the ones that leave.
  decks boolean := false;
  why_not text;
begin
  select i.id into own from jsonb_array_elements(batch) b join publishing.items i on i.id = b ->> 'id'
   where i.kind = 'book' limit 1;
  if found then raise exception 'unsupported_kind: %', own using errcode = 'P0409'; end if;
  drop table if exists pg_temp.b;
  drop table if exists pg_temp.gone;
  pub := publishing.publish_items(batch, by_whom, why);

  -- The addresses that change are let go first: two articles may swap theirs.
  update public.notes n set slug = 'moving-' || md5(n.id), code = null
    from publishing.publication_items p join publishing.version_entries e
      on e.item_id = p.item_id and e.version = p.to_version and e.key = '@article'
    join publishing.parts t on t.hash = e.hash
   where p.publication_id = pub and p.item_id = 'note:' || n.id
     and (t.body ->> 'slug', t.body ->> 'code') is distinct from (n.slug, n.code);
  update public.quizzes q set slug = 'moving-' || md5(q.id)
    from publishing.publication_items p join publishing.version_entries e
      on e.item_id = p.item_id and e.version = p.to_version and e.key = '@test'
    join publishing.parts t on t.hash = e.hash
   where p.publication_id = pub and p.item_id = 'quiz:' || q.id
     and (t.body ->> 'slug', t.body ->> 'assessmentId') is distinct from (q.slug, q.assessment_id);

  -- The courses come first and leave last: the articles and the tests hang from their assessments.
  for x in select i.id, i.kind, i.live_version as version
             from publishing.publication_items p join publishing.items i on i.id = p.item_id
            where p.publication_id = pub
            order by case when i.kind = 'course' then case when i.live_version is null then 4 else 1 end
                          when i.kind = 'card_design' then 1 when publishing.is_deck(i.kind) then 3
                          when i.live_version is null then 0 else 2 end, i.id loop
    own := substr(x.id, strpos(x.id, ':') + 1);
    begin
      if publishing.is_deck(x.kind) then
        if not decks then perform publishing.write_decks(pub); end if;
        decks := true;
      elsif x.kind = 'card_design' then
        if x.version is null then raise foreign_key_violation; end if;
        perform publishing.write_design(publishing.document(x.id, x.version));
      elsif x.kind = 'curriculum' then
        delete from public.curriculum;
        if x.version is not null then
          perform public.save_curriculum(publishing.document(x.id, x.version) -> 'curriculum',
            (select v.content_hash from publishing.item_versions v where v.item_id = x.id and v.version = x.version));
        end if;
      elsif x.version is null then
        if x.kind = 'course' then
          delete from public.assessments a where a.course_id = own;
          delete from public.courses c where c.id = own;
        else
          if x.kind = 'quiz' then perform publishing.keep_question_versions(own); end if;
          perform public.unpublish_content(x.kind, own, why, by_whom, true);
        end if;
      elsif x.kind = 'course' then perform publishing.write_course(publishing.document(x.id, x.version));
      elsif x.kind = 'note' then perform publishing.write_note(publishing.document(x.id, x.version));
      else perform publishing.write_quiz(publishing.document(x.id, x.version));
      end if;
    exception
      when foreign_key_violation then
        get stacked diagnostics why_not = constraint_name;
        raise exception '%: %', case when x.kind in ('course', 'card_design') then 'has_material'
                                     when why_not in ('anki_notes_note_type_id_fkey', 'anki_decks_preset_fkey') then 'needs_design'
                                     else 'needs_course' end, x.id
          using errcode = 'P0409';
      when unique_violation then
        raise exception 'address_taken: %', x.id using errcode = 'P0409';
    end;
  end loop;

  for x in select p.item_id as id, p.to_version as version
             from publishing.publication_items p join publishing.items i on i.id = p.item_id and i.kind = 'course'
            where p.publication_id = pub and p.to_version is not null loop
    begin
      perform publishing.drop_left_assessments(x.id, x.version);
    exception when foreign_key_violation then
      raise exception 'has_material: %', x.id using errcode = 'P0409';
    end;
  end loop;

  if exists (select from publishing.publication_items p where p.publication_id = pub and p.item_id like 'card_design:%') then
    perform publishing.drop_unused_design();
  end if;
  for x in select distinct i.assessment_id as id from publishing.items i
            where publishing.is_deck(i.kind) and (
              exists (select from publishing.publication_items p where p.publication_id = pub and p.item_id = i.id)
              or i.live_version is not null and exists (
                select from publishing.publication_items p where p.publication_id = pub and p.item_id like 'card_design:%')) loop
    perform publishing.write_card_index(x.id);
  end loop;

  -- What was never out and was compared with something else is compared again with what is live now.
  for x in select v.item_id, v.version from publishing.item_versions v
             join publishing.publication_items p on p.item_id = v.item_id and p.publication_id = pub
             join publishing.items i on i.id = v.item_id
            where v.status = 'preparing' or v.status = 'ready' and v.base_version is distinct from i.live_version
              and not exists (select from publishing.publication_items o
                               where o.item_id = v.item_id and o.to_version = v.version) loop
    perform publishing.prepare_version(x.item_id, x.version);
  end loop;
  return pub;
end $$;

-- The images a document names, for the ones that are already on the site (an upload says its own).
create function publishing.media_of(kind text, doc jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(distinct m[1]), '[]')
    from regexp_matches(case when kind = 'note' then doc ->> 'html' else doc::text end,
                        case when kind = 'note' then 'data-media="([^"]+)"'
                             when kind in ('deck', 'gymkana') then '(?:data-media=\\"|"thumb": ")([^"\\]+)'
                             else '"media": ?"([^"]+)"' end, 'g') as m
$$;

-- What the students read, as the documents an upload would bring.
create function publishing.on_site() returns table (kind text, id text, hash text, doc jsonb)
language sql stable set search_path = '' as $$
  select 'course' as kind, c.id, null::text as hash, jsonb_build_object(
           'id', c.id, 'semester', c.semester, 'semesterName', s.name, 'name', c.name, 'emoji', c.emoji,
           'position', c.position, 'assessments', (
             select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'courseId', a.course_id, 'name', a.name,
                      'position', a.position, 'suggestedDate', a.suggested_date) order by a.position, a.id), '[]')
               from public.assessments a where a.course_id = c.id)) as doc
    from public.courses c join public.semesters s on s.number = c.semester
  union all
  select 'note', n.id, n.hash, n.document || jsonb_strip_nulls(jsonb_build_object(
           'id', n.id, 'slug', n.slug, 'courseId', n.course_id, 'assessmentId', n.assessment_id, 'kind', n.kind,
           'title', n.title, 'subtitle', n.subtitle, 'position', n.position, 'code', n.code,
           'versionHash', n.version_hash)) || jsonb_build_object('sections', (
             select coalesce(jsonb_agg(jsonb_build_object('anchor', t.anchor, 'title', t.title, 'level', t.level,
                      'text', t.body) order by t.position), '[]')
               from public.note_sections t where t.note_id = n.id))
    from public.notes n
  union all
  select 'quiz', q.id, q.hash, q.document || jsonb_build_object(
           'id', q.id, 'slug', q.slug, 'courseId', q.course_id, 'assessmentId', q.assessment_id, 'title', q.title,
           'position', q.position, 'questionCount', q.question_count, 'sectionCount', q.section_count,
           'sections', (
             select jsonb_agg(s.v || jsonb_build_object('groups', (
                      select jsonb_agg((g.v - 'questionCount') || jsonb_build_object('questions', (
                               select coalesce(jsonb_agg(u.document order by u.position), '[]')
                                 from public.quiz_questions u
                                where u.quiz_id = q.id and u.section_id = s.v ->> 'id' and u.group_id = g.v ->> 'id'))
                               order by g.i)
                        from jsonb_array_elements(s.v -> 'groups') with ordinality as g (v, i))) order by s.i)
               from jsonb_array_elements(q.document -> 'sections') with ordinality as s (v, i)))
    from public.quizzes q
$$;

-- What is on the site and is not a piece yet becomes the first version of one, already live. `only`: that one alone.
create function publishing.adopt(by_whom text, only_item text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  batch jsonb := '[]';
begin
  for x in select * from (select * from publishing.on_site() union all select * from publishing.decks_on_site(only_item)) s
            where (only_item is null or s.kind || ':' || s.id = only_item)
              and not exists (select from publishing.items i where i.id = s.kind || ':' || s.id) loop
    if exists (select from jsonb_array_elements(x.doc -> 'notes') n where n -> 'index' = 'null') then
      raise exception 'no_site_index: %:%', x.kind, x.id using errcode = 'P0422';
    end if;
    batch := batch || jsonb_build_object('from', null, 'to', 1, 'id', publishing.keep_version(jsonb_build_object(
      'kind', x.kind, 'document', x.doc, 'hash', x.hash, 'schemaVersion', coalesce(
        (select (m.value #>> '{}')::integer from public.content_meta m where m.key = 'schema_version'), 1),
      'by', by_whom, 'media', publishing.media_of(x.kind, x.doc)))
      ->> 'item');
  end loop;
  if jsonb_array_length(batch) > 0 then
    drop table if exists pg_temp.b;
    drop table if exists pg_temp.gone;
    perform publishing.publish_items(batch, by_whom);
  end if;
  return jsonb_array_length(batch);
end $$;

-- What the importer uploads. A piece the site already has is adopted before, so that there is always a way back to it.
create function publishing.add_version(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item constant text := (p ->> 'kind') || ':' || (p -> 'document' ->> 'id');
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));
  if not exists (select from publishing.items i where i.id = item) then
    perform publishing.adopt(p ->> 'by', coalesce(item, ''));
  end if;
  if p ->> 'kind' = 'card_design' then
    return publishing.keep_version(jsonb_set(p, '{document}', publishing.whole_design(p -> 'document', p ? 'partial')));
  end if;
  return publishing.keep_version(p);
end $$;

create function publishing.last_publication() returns bigint
language sql stable set search_path = '' as $$ select coalesce(max(id), 0) from publishing.publications $$;

-- The API's role comes in only by these, which run as the owner.
revoke all on all functions in schema publishing from public;
revoke execute on all functions in schema publishing from service_role;
grant execute on function publishing.add_version(jsonb), publishing.publish(jsonb, text, text), publishing.adopt(text, text),
  publishing.last_publication() to service_role;
