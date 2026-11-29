-- Plan «tests-c3-anatomia-2», point 13: the web learns each question's version, and which answers still count.
--
-- A question's version goes up with any change of its document (a comma of its explanation, its «cambio», its unit),
-- so counting only the answers to the current version would wipe a question's history without its answer changing.
-- quiz_questions gets `answer_version`, the version since which what it asks and its answer are the same: a question's
-- first, or the last one at which release_question_class() said «answer». publish_release() decides it next to
-- `version` (both are decided columns, as release_tables() and draft_pending_changes() list them), and quiz_section()
-- gives both with each question (`version`, `answerVersion`). An answer counts if it was given to a version from that
-- one to the current one (a later one was undone); an answer from before this (without a version) counts only while
-- `answer_version` is 1.
--
-- The questions already published with a version above 1 take it as their answer version: whether their answer
-- changed on the way is not known any more, and counting an answer to an older key as right would be worse than
-- leaving out an answer that would have counted.
--
-- release_question_class(): `change` (what was corrected since the source) and `unit` (its week) are neutral, as the
-- explanation is: neither changes what is asked nor its answer.
--
-- Additive: one column with its default, and the same functions with the same signatures; a Worker of before reads
-- the two keys more of each question and ignores them. Ends rebuilding the draft, as every migration of the content.

alter table public.quiz_questions
  add column answer_version integer not null default 1 check (answer_version >= 1),
  add constraint quiz_questions_answer_version_not_after check (answer_version <= version);

update public.quiz_questions set answer_version = version where version > 1;

CREATE OR REPLACE FUNCTION public.release_tables()
 RETURNS TABLE(tbl text, ord integer, pk text[], cols text[], decided text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  tables text[];
  done text[] := '{}';
  next_one text;
  i integer := 0;
begin
  select array_agg(m.name order by m.name) into tables
    from public.draft_mirror() m where m.kind = 'table' and m.name <> 'anki_card_changes';
  if tables is null then
    return;
  end if;
  while cardinality(done) < cardinality(tables) loop
    select x into next_one
      from unnest(tables) x
     where not (x = any (done))
       and not exists (
         select from pg_catalog.pg_constraint c
           join pg_catalog.pg_class f on f.oid = c.confrelid
          where c.contype = 'f' and c.conrelid = format('public.%I', x)::regclass
            and f.relnamespace = 'public'::regnamespace and f.relname <> x
            and f.relname::text = any (tables) and not (f.relname::text = any (done)))
     order by x
     limit 1;
    if next_one is null then
      raise exception 'release_tables: the foreign keys of public go in a circle';
    end if;
    i := i + 1;
    tbl := next_one;
    ord := i;
    select array_agg(a.attname::text order by k.n) into pk
      from pg_catalog.pg_index x
      cross join lateral unnest(x.indkey) with ordinality as k (attnum, n)
      join pg_catalog.pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.attnum
     where x.indrelid = format('public.%I', next_one)::regclass and x.indisprimary;
    if pk is null then
      raise exception 'release_tables: public.% has no primary key, and publishing goes by it', next_one;
    end if;
    select array_agg(a.attname::text order by a.attnum) into cols
      from pg_catalog.pg_attribute a
     where a.attrelid = format('public.%I', next_one)::regclass and a.attnum > 0 and not a.attisdropped
       and a.attgenerated = '';
    -- Revisión de cero (1.7, parte 3): the columns are compared as publishing compares them (`row(…) is distinct
    -- from row(…)`); a type without equality (json, xml, point) stops here, at the migration that brings it.
    execute format('select from public.%1$I p where row(%2$s) is distinct from row(%2$s) limit 0', next_one,
                   (select string_agg(format('p.%I', c), ', ') from unnest(cols) c));
    decided := case next_one
                 when 'notes' then array['version', 'published_at', 'version_at']
                 when 'quiz_questions' then array['version', 'answer_version']
                 else '{}'::text[] end;
    return next;
    done := done || next_one;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.draft_pending_changes()
 RETURNS TABLE(tbl text, rows bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  cols text;
  n bigint;
begin
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    return;
  end if;
  -- (by draft_mirror(), not release_tables(): in the middle of a migration a table may not be publishable yet, and
  -- rebuild_draft() says better why)
  for r in select m.name as tbl,
                  case m.name when 'notes' then array['version', 'published_at', 'version_at']
                              when 'quiz_questions' then array['version', 'answer_version'] else '{}'::text[] end as decided
             from public.draft_mirror() m
            where m.kind = 'table' and m.name not in ('anki_card_changes', 'content_meta') order by m.name loop
    if to_regclass(format('draft.%I', r.tbl)) is null then
      continue;
    end if;
    -- (as text: in the middle of a migration a column of public may have another type than the draft's)
    select string_agg(format('%I::text', a.attname), ', ' order by a.attnum) into cols
      from pg_catalog.pg_attribute a
     where a.attrelid = format('public.%I', r.tbl)::regclass and a.attnum > 0 and not a.attisdropped
       and a.attgenerated = '' and not (a.attname::text = any (r.decided))
       and exists (select from pg_catalog.pg_attribute b
                    where b.attrelid = format('draft.%I', r.tbl)::regclass and b.attname = a.attname
                      and b.attnum > 0 and not b.attisdropped and b.attgenerated = '');
    if cols is null then
      continue;
    end if;
    execute format(
      'select count(*) from ((select %1$s from draft.%2$I except all select %1$s from public.%2$I)
                             union all
                             (select %1$s from public.%2$I except all select %1$s from draft.%2$I)) x',
      cols, r.tbl)
      into n;
    if n > 0 then
      tbl := r.tbl;
      rows := n;
      return next;
    end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.release_question_class(old_doc jsonb, new_doc jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  k text;
  neutral text[] := array['explanation', 'optionExplanations', 'origin', 'figureBeside', 'change', 'unit'];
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

CREATE OR REPLACE FUNCTION public.quiz_section(quiz_id text, section_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with quiz as (
    select q.id, s.value as section
      from public.quizzes q
      cross join lateral jsonb_array_elements(q.document -> 'sections') as s (value)
     where q.id = quiz_section.quiz_id and s.value ->> 'id' = quiz_section.section_id
  ),
  groups as (
    select g.value as grp, g.ordinality as i
      from quiz cross join lateral jsonb_array_elements(quiz.section -> 'groups') with ordinality as g
  )
  select jsonb_build_object(
    'quizId', quiz.id,
    'sectionId', quiz_section.section_id,
    'groups', coalesce((
      select jsonb_agg(
               (groups.grp - 'questionCount') || jsonb_build_object('questions', (
                 select coalesce(jsonb_agg(qq.document || jsonb_build_object('version', qq.version,
                                                                'answerVersion', qq.answer_version)
                                          order by qq.position), '[]'::jsonb)
                   from public.quiz_questions qq
                  where qq.quiz_id = quiz.id and qq.section_id = quiz_section.section_id
                    and qq.group_id = groups.grp ->> 'id'))
             order by groups.i)
        from groups), '[]'::jsonb))
    from quiz;
$function$;

CREATE OR REPLACE FUNCTION public.publish_release(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '55s'
AS $function$
declare
  fp text;
  rid integer;
  wanted text[];
  missing text;
  found text;
  t record;
  keys_p text;
  keys_d text;
  keys_k text;
  key_of text;
  cmp_p text;
  cmp_d text;
  vals text;
  sets text;
  vjoin text;
  n bigint;
  counts jsonb := '{}'::jsonb;
  dg_draft jsonb;
  dg_public jsonb;
  dg_after jsonb;
  result jsonb;
  draft_schema jsonb;
  seq record;
  uq_table text;
  uq_name text;
  uq_detail text;
begin
  if p is null or jsonb_typeof(p) <> 'object'
     or jsonb_typeof(p -> 'fingerprint') is distinct from 'string'
     or jsonb_typeof(p -> 'title') is distinct from 'string'
     or length(btrim(p ->> 'title')) not between 1 and 300
     or jsonb_typeof(p -> 'schemaVersion') is distinct from 'number'
     or jsonb_typeof(p -> 'checks') is distinct from 'object'
     or length((p -> 'checks')::text) > 200000
     or jsonb_typeof(p -> 'by') is distinct from 'string'
     or length(btrim(p ->> 'by')) not between 1 and 320
     or (p ? 'marks' and jsonb_typeof(p -> 'marks') is distinct from 'array') then
    raise exception 'publish_release: invalid' using errcode = 'P0422',
      detail = 'p needs fingerprint, title, schemaVersion, checks and by';
  end if;
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = 'there is no draft schema';
  end if;

  -- One publication (or undoing) at a time. Nothing else writes the content meanwhile (imports to the draft, a
  -- `npm run unpublish`, reset_draft() wait for it); the students' reads do not wait. Public first, as unpublish does.
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  -- (the tables it publishes, worked out once: release_tables() reads the catalog)
  drop table if exists pg_temp.release_t;
  create temporary table release_t on commit drop as select * from public.release_tables();
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  execute 'lock table '
          || (select string_agg(format('draft.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ' in share row exclusive mode';

  -- One pass over each schema: the fingerprint the panel showed, and public's digests before publishing.
  dg_draft := public.release_digests('draft');
  dg_public := public.release_digests('public');
  fp := public.release_digests_fingerprint(dg_public, dg_draft);
  if p ->> 'fingerprint' is distinct from fp then
    raise exception 'publish_release: fingerprint' using errcode = 'P0409',
      detail = 'the draft or what is published changed since the panel showed it';
  end if;
  select string_agg(d.name || ' ' || d.problem, '; ') into found from public.draft_drift() d;
  if found is not null then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = found;
  end if;
  draft_schema := (select m.value from draft.content_meta m where m.key = 'schema_version');
  if draft_schema is distinct from p -> 'schemaVersion' then
    raise exception 'publish_release: schema_version' using errcode = 'P0422',
      detail = format('the draft is of version %s and the Worker understands %s',
                      coalesce(draft_schema::text, 'none'), p ->> 'schemaVersion');
  end if;
  wanted := array['phone', 'answers']
            || coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'marks', '[]')) as x),
                        '{}');
  select string_agg(w, ', ' order by w) into missing
    from (select distinct w from unnest(wanted) w) w
   where not exists (select from public.release_marks m where m.fingerprint = fp and m.mark = w.w);
  if missing is not null then
    raise exception 'publish_release: marks' using errcode = 'P0422', detail = missing;
  end if;
  if (p -> 'checks' -> 'blocking') is distinct from '0'::jsonb
     or (p -> 'checks' -> 'ready') is distinct from 'true'::jsonb then
    raise exception 'publish_release: blocked' using errcode = 'P0422',
      detail = 'the review list has rules that stop it, or it is not done';
  end if;

  -- What the database checks again by itself: nothing of content/unpublished.json (the list the draft was imported
  -- with) goes back to the site, and IMAIOS is never published.
  with u as (
    select x ->> 'kind' as kind, x ->> 'id' as id
      from jsonb_array_elements(coalesce((select m.value from draft.content_meta m where m.key = 'unpublished'),
                                         '[]'::jsonb)) as x
  )
  select string_agg(u.kind || ' ' || u.id, ', ' order by u.kind, u.id) into found from u
   where (u.kind = 'note' and exists (select from draft.notes n where n.id = u.id or n.code = u.id or n.slug = u.id))
      or (u.kind = 'quiz' and exists (select from draft.quizzes z where z.id = u.id))
      or (u.kind = 'deck' and exists (select from draft.anki_decks k where k.id = u.id or k.name = u.id))
      or (u.kind = 'image'
          and (exists (select from draft.notes n where strpos(n.document ->> 'html', u.id) > 0)
               or exists (select from draft.anki_cards c
                           where strpos(c.front_html, u.id) > 0 or strpos(c.back_html, u.id) > 0)
               or exists (select from draft.quiz_questions q where strpos(q.document::text, u.id) > 0)));
  if found is not null then
    raise exception 'publish_release: unpublished' using errcode = 'P0422', detail = found;
  end if;
  select string_agg(x, ', ' order by x) into found from (
    select 'card ' || coalesce(d.code, d.guid) as x
      from draft.anki_notes d left join public.anki_notes o on o.guid = d.guid
     where o.hash is distinct from d.hash
       and (d.fields::text ~* 'imaios' or array_to_string(d.tags, ' ') ~* 'imaios')
    union all
    select 'article ' || d.id from draft.notes d left join public.notes o on o.id = d.id
     where o.hash is distinct from d.hash and d.document::text ~* 'imaios'
    union all
    select 'test ' || d.id from draft.quizzes d left join public.quizzes o on o.id = d.id
     where o.hash is distinct from d.hash
       and (d.title ~* 'imaios' or d.document::text ~* 'imaios'
            or exists (select from draft.quiz_questions q where q.quiz_id = d.id and q.document::text ~* 'imaios'))
    union all
    select 'deck ' || d.id from draft.anki_decks d left join public.anki_decks o on o.id = d.id
     where o.name is distinct from d.name and d.name ~* 'imaios'
    limit 20) z;
  if found is not null then
    raise exception 'publish_release: imaios' using errcode = 'P0422', detail = found;
  end if;
  -- (a draft equal to what is published, `empty`, is known by what the writing below does: it changes nothing, and
  -- the whole publication goes back)

  rid := coalesce((select max(r.id) from public.releases r), 0) + 1;
  -- Only the last publication can be undone: the «before» of the older ones is not needed any more.
  delete from public.release_changes where true;
  insert into public.releases (id, status, title, schema_version, fingerprint, before_fingerprint, before_digests,
                               shape, checks, published_by)
  values (rid, 'published', btrim(p ->> 'title'), (p ->> 'schemaVersion')::integer, fp,
          public.release_digests_fingerprint(dg_public), dg_public, public.release_shape(), p -> 'checks',
          btrim(p ->> 'by'));

  -- The versions (docs/plan/areas/publicacion-y-anuncios.md, section 3), decided here against what is published, not
  -- copied from the draft (where each import gave its own). An article keeps its version if what the reader sees did
  -- not change (its version_hash); if it did, the next one after the highest it ever had, also through a publication
  -- that was undone, so that a number is never given twice. An article that comes back (taken off with npm run
  -- unpublish) goes on from the version it had. A question goes up when its document changes; its answer version
  -- (the version since which its answer is the same) moves with it only when what it asks or its answer changed.
  drop table if exists pg_temp.release_v_notes, pg_temp.release_v_quiz_questions;
  create temporary table release_v_notes on commit drop as
  select d.id,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version
              else greatest(coalesce(b.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.published_at
              else coalesce(b.published_at, h.published_at, now()) end as published_at,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version_at
              else now() end as version_at
    from draft.notes d
    left join public.notes o on o.id = d.id
    left join public.unpublished_note_versions k on o.id is null and k.note_id = d.id
    left join public.release_versions h on h.kind = 'note' and h.key = d.id
    cross join lateral (
      select case when o.id is not null then o.version else k.version end as version,
             case when o.id is not null then o.version_hash else k.version_hash end as version_hash,
             case when o.id is not null then o.published_at else k.published_at end as published_at,
             case when o.id is not null then o.version_at else k.version_at end as version_at
    ) b;
  create temporary table release_v_quiz_questions on commit drop as
  select d.quiz_id, d.id,
         case when o.id is not null and o.document = d.document then o.version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when o.id is not null and o.document = d.document then o.answer_version
              -- (a version above the published one was given by a publication that was undone, and its answers may
              -- be to another key: from here on they do not count either)
              when o.id is not null and coalesce(h.version, 0) <= o.version
                   and public.release_question_class(o.document, d.document) <> 'answer'
                then o.answer_version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as answer_version
    from draft.quiz_questions d
    left join public.quiz_questions o on o.quiz_id = d.quiz_id and o.id = d.id
    left join public.release_versions h on h.kind = 'question' and h.key = d.quiz_id || '/' || d.id;
  -- (a temporary table has no statistics until it is analyzed: the joins below would guess its size)
  analyze pg_temp.release_v_notes;
  analyze pg_temp.release_v_quiz_questions;

  -- Revisión de cero (1.7, parte 3): the writing, in a block that says which key collided if a value that has to be
  -- unique (a slug, a code) goes from a piece that leaves or changes to one that comes in.
  begin
  -- An article that comes back would take its version from unpublished_note_versions (its trigger, step 1.5): it was
  -- decided above, so that row goes now (and comes back if the publication is undone).
  with x as (
    delete from public.unpublished_note_versions k
     where exists (select from draft.notes d where d.id = k.note_id)
       and not exists (select from public.notes o where o.id = k.note_id)
    returning k.*
  )
  insert into public.release_changes (release_id, table_name, op, key, before)
  select rid, 'unpublished_note_versions', 'delete', jsonb_build_object('note_id', x.note_id), to_jsonb(x) from x;

  -- 1. What is new, parents first; 2. what changed, parents first (a card that moves to a new deck finds it); 3. what
  -- left, children first (a deck goes after the cards that moved out of it). Each with its «before».
  for t in select * from pg_temp.release_t order by ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    -- (overriding system value: a content table whose key is an identity takes the draft's values, as the draft gave
    -- them; its sequence is moved after the loops. Revisión de cero, 1.7, parte 3.)
    execute format(
      'with x as (insert into public.%1$I as x (%2$s) overriding system value select %3$s from draft.%1$I d%4$s
                   where not exists (select from public.%1$I p where %5$s) returning x.*)
       insert into public.release_changes (release_id, table_name, op, key)
       select $1, %6$L, ''insert'', %7$s from x',
      t.tbl, (select string_agg(format('%I', c), ', ') from unnest(t.cols) c), vals, vjoin, keys_p, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl], jsonb_build_object('insert', n, 'update', 0, 'delete', 0));
  end loop;

  for t in select * from pg_temp.release_t order by ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, p.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    cmp_p := (select 'row(' || string_agg(format('p.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    cmp_d := (select 'row(' || string_agg(format('d.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    sets := (select string_agg(format('%I', c), ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    if sets is null then
      continue;
    end if;
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    -- The rows that differ, compared once: their «before» is kept, and the update finds them by those keys.
    execute format(
      'insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %1$L, ''update'', %2$s, to_jsonb(p)
         from public.%1$I p join draft.%1$I d on %3$s where %4$s is distinct from %5$s',
      t.tbl, key_of, keys_p, cmp_p, cmp_d)
      using rid;
    get diagnostics n = row_count;
    if n > 0 then
      keys_k := (select string_agg(format('k.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
      execute format(
        'update public.%1$I p set (%2$s) = row(%3$s)
           from (select k.* from public.release_changes c
                  cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
                 where c.release_id = $1 and c.table_name = %1$L and c.op = ''update'') k
           join draft.%1$I d on %4$s%5$s
          where %6$s',
        t.tbl, sets, vals, keys_k, vjoin,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k))
        using rid;
    end if;
    counts := jsonb_set(counts, array[t.tbl, 'update'], to_jsonb(n));
  end loop;

  for t in select * from pg_temp.release_t order by ord desc loop
    keys_d := (select string_agg(format('d.%1$I = p.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    execute format(
      'with x as (delete from public.%1$I p where not exists (select from draft.%1$I d where %2$s) returning p.*)
       insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %3$L, ''delete'', %4$s, to_jsonb(x) from x',
      t.tbl, keys_d, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl, 'delete'], to_jsonb(n));
  end loop;
  exception when unique_violation then
    get stacked diagnostics uq_table = table_name, uq_name = constraint_name, uq_detail = pg_exception_detail;
    raise exception 'publish_release: unique' using errcode = 'P0422',
      detail = format('%s (%s): %s', uq_table, uq_name, uq_detail);
  end;

  -- Nothing written (but how the draft was imported, content_meta, which alone is no change: as
  -- draft_pending_changes() and the panel count): the draft is what is published, and everything goes back.
  if not exists (select from jsonb_each(counts) e
                  where e.key <> 'content_meta'
                    and (e.value ->> 'insert')::bigint + (e.value ->> 'update')::bigint
                        + (e.value ->> 'delete')::bigint > 0) then
    raise exception 'publish_release: empty' using errcode = 'P0422', detail = 'the draft is what is published';
  end if;

  -- Revisión de cero (1.7, parte 3): the sequences of the published tables (an identity or serial key) go on after
  -- what came from the draft, in public as in the draft: reset_draft() gives the draft public's, and a draft behind
  -- its own rows would collide with them at the next import.
  for seq in select pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) as pub,
                    pg_catalog.pg_get_serial_sequence(format('draft.%I', x.tbl), a.attname) as drf
               from pg_temp.release_t x
               join pg_catalog.pg_attribute a on a.attrelid = format('public.%I', x.tbl)::regclass
                and a.attnum > 0 and not a.attisdropped
              where pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) is not null loop
    if seq.drf is not null then
      execute format('select pg_catalog.setval(%L, greatest(p.last_value, d.last_value), p.is_called or d.is_called)
                        from %s p, %s d', seq.pub, seq.pub, seq.drf);
    end if;
  end loop;

  -- The highest versions, for the next publications (also the ones of what left: if it comes back, it goes on).
  insert into public.release_versions as h (kind, key, version, published_at)
  select 'note', x.id, x.version, x.published_at from (
    select o.id, o.version, o.published_at
      from (select distinct c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'notes' and c.op in ('insert', 'update')) w
      join public.notes o on o.id = w.id
     where o.version is not null
    union all
    select c.before ->> 'id', (c.before ->> 'version')::integer, (c.before ->> 'published_at')::timestamptz
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'notes' and c.op = 'delete' and c.before ->> 'version' is not null
  ) x
  on conflict (kind, key) do update
    set version = greatest(h.version, excluded.version), published_at = coalesce(h.published_at, excluded.published_at)
  where h.version < excluded.version or h.published_at is null;
  insert into public.release_versions as h (kind, key, version)
  select 'question', x.k, x.version from (
    select o.quiz_id || '/' || o.id as k, o.version
      from (select distinct c.key ->> 'quiz_id' as quiz_id, c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'quiz_questions' and c.op in ('insert', 'update')) w
      join public.quiz_questions o on o.quiz_id = w.quiz_id and o.id = w.id
    union all
    select (c.before ->> 'quiz_id') || '/' || (c.before ->> 'id'), (c.before ->> 'version')::integer
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'quiz_questions' and c.op = 'delete'
  ) x
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version)
  where h.version < excluded.version;

  -- The draft ends equal to what is published: the versions decided here, and the record of cards moved and taken
  -- out (which each schema writes by itself; reset_draft() copies it the same way).
  update draft.notes d set version = o.version, published_at = o.published_at, version_at = o.version_at
    from public.notes o
   where o.id = d.id and row(d.version, d.published_at, d.version_at) is distinct from
                         row(o.version, o.published_at, o.version_at);
  update draft.quiz_questions d set version = o.version, answer_version = o.answer_version
    from public.quiz_questions o
   where o.quiz_id = d.quiz_id and o.id = d.id
     and row(d.version, d.answer_version) is distinct from row(o.version, o.answer_version);
  delete from draft.anki_card_changes where true;
  insert into draft.anki_card_changes select * from public.anki_card_changes;
  perform pg_catalog.setval('draft.anki_card_change_seq', s.last_value, s.is_called)
     from public.anki_card_change_seq s;

  -- What publishing wrote is what the draft has, every column (the rows it did not write were equal already: that is
  -- why it did not write them), and public's digests after it are the ones before moved by those rows.
  dg_after := dg_public;
  for t in select * from pg_temp.release_t order by ord loop
    continue when (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint
                  + (counts -> t.tbl ->> 'delete')::bigint = 0;
    if (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint > 0 then
      execute format(
        'select string_agg(c.key::text, '', '' order by c.key::text)
           from public.release_changes c
          cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
           left join public.%1$I p on %2$s
           left join draft.%1$I d on %3$s
          where c.release_id = $1 and c.table_name = %1$L and c.op in (''insert'', ''update'')
            and (p.%4$I is null or d.%4$I is null or row(%5$s) is distinct from row(%6$s))',
        t.tbl,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        (select string_agg(format('d.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        t.pk[1],
        (select string_agg(format('p.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)),
        (select string_agg(format('d.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)))
        into found using rid;
      if found is not null then
        -- (it never should: a trigger of public that changes what it is given would do it)
        raise exception 'publish_release: after publishing, the draft is not what is published: % %',
          t.tbl, left(found, 500);
      end if;
    end if;
    -- (Revisión de cero, 1.7, parte 5: the keys it deleted are read too: a row that came back after its delete is
    -- in public, and the digest after has to have it)
    dg_after := public.release_digest_shift(dg_after, t.tbl,
                  public.release_rows_digest(rid, t.tbl, array['insert', 'update', 'delete'], 'current'),
                  public.release_rows_digest(rid, t.tbl, array['update', 'delete'], 'before'));
  end loop;
  -- Revisión de cero (1.7, parte 5): the rows checked above are the ones publishing wrote; a row it could not write
  -- in or take out (a trigger that skips it) is not among them, and public would be left different from the draft
  -- without anybody seeing it (before part 5, draft_pending_changes() over the whole tables saw it). The draft does
  -- not change while publishing but in the columns publishing decides, so public's digests after it have to be the
  -- draft's; where a digest reads a decided column (quiz_questions.version and answer_version), its number of rows.
  select string_agg(x.tbl, ', ' order by x.ord) into found
    from pg_temp.release_t x
   where case when public.release_digest_columns(x.tbl) && x.decided
              then dg_after -> x.tbl -> 0 is distinct from dg_draft -> x.tbl -> 0
              else dg_after -> x.tbl is distinct from dg_draft -> x.tbl end;
  if found is not null then
    raise exception 'publish_release: after publishing, the draft is not what is published: %', found;
  end if;

  -- The marks were for the draft that was just published.
  delete from public.release_marks where true;
  update public.releases r
     set changes = counts, public_digests = dg_after,
         public_fingerprint = public.release_digests_fingerprint(dg_after)
   where r.id = rid
  returning jsonb_build_object('id', r.id, 'title', r.title, 'publishedAt', r.published_at, 'changes', r.changes)
    into result;
  return result;
end;
$function$;

select public.rebuild_draft();
