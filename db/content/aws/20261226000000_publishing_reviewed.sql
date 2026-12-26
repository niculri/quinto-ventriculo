-- «Publicaciones», after its review: a big deck uploads fast, a question nobody answered is asked again in the next upload, a
-- deck changes assessment only when it is published, and what was told of a piece is taken back with it.

-- The note of each card and of each '@note': joined by it, not by reading every key.
alter table publishing.version_entries add column guid text generated always as (
  case when source_ord is not null then publishing.guid_of(key) when key like '@note %' then substr(key, 7) end) stored;
create index version_entries_note on publishing.version_entries (item_id, version, guid) where guid is not null;
create index version_entries_guid on publishing.version_entries (guid, item_id, version) where guid is not null;

create or replace function publishing.match_cards(of_item text, of_version integer, links jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  drop table if exists pg_temp.new_cards;
  drop table if exists pg_temp.old_cards;
  create temp table new_cards on commit drop as
    select e.key, e.guid, e.source_ord as src, null::text as as_key, null::text as identity
      from publishing.version_entries e
     where e.item_id = of_item and e.version = of_version and e.source_ord is not null
       and (links = '{}' or links ? e.guid);
  analyze pg_temp.new_cards;

  -- Each note as it last was in this deck; one that is new here, as it is live in another.
  create temp table old_cards on commit drop as
    with guids as (
      select distinct n.guid, coalesce(links ->> n.guid, n.guid) as was from pg_temp.new_cards n
    ), here as (
      select distinct on (e.guid) e.guid, e.key, e.item_id, e.version
        from publishing.version_entries e
       where e.item_id = of_item and e.version < of_version and e.source_ord is null and e.guid in (select g.was from guids g)
       order by e.guid, e.version desc
    ), there as (
      select distinct on (e.guid) e.guid, e.key, e.item_id, e.version
        from publishing.version_entries e join publishing.items i on i.id = e.item_id and i.live_version = e.version
       where e.item_id <> of_item and publishing.is_deck(i.kind) and e.source_ord is null
         and e.guid in (select g.was from guids g) and e.guid not in (select h.guid from here h)
       order by e.guid, e.item_id
    )
    select g.guid, c.source_ord as src, case when g.was = g.guid then c.key end as key, c.identity,
           publishing.asks(p.body) ->> c.source_ord::text as asks, false as taken
      from (select * from here union all select * from there) f
      join guids g on g.was = f.guid
      join publishing.version_entries n on n.item_id = f.item_id and n.version = f.version and n.key = f.key
      join publishing.parts p on p.hash = n.hash
      join publishing.version_entries c on c.item_id = f.item_id and c.version = f.version and c.source_ord is not null and c.guid = g.was;
  create index on pg_temp.old_cards (guid, src);
  analyze pg_temp.old_cards;
  alter table pg_temp.new_cards add column asks text;
  update pg_temp.new_cards n set asks = publishing.asks(p.body) ->> n.src::text
    from publishing.version_entries e join publishing.parts p on p.hash = e.hash
   where e.item_id = of_item and e.version = of_version and e.guid = n.guid and e.source_ord is null
     and n.guid in (select o.guid from pg_temp.old_cards o);

  -- 1: the same number asks the same. 2: what a number asked is now in another. 3: the same number, reworded.
  update pg_temp.new_cards n set identity = o.identity, as_key = coalesce(o.key, n.key)
    from pg_temp.old_cards o where o.guid = n.guid and o.src = n.src and o.asks is not distinct from n.asks;
  update pg_temp.old_cards o set taken = true where o.identity in (select n.identity from pg_temp.new_cards n);
  update pg_temp.new_cards n set identity = m.identity, as_key = coalesce(m.old_key, n.key)
    from (
      select a.key, b.identity, b.key as old_key
        from (select x.*, row_number() over (partition by x.guid, x.asks order by x.src) as i
                from pg_temp.new_cards x where x.identity is null and x.asks <> '') a
        join (select x.*, row_number() over (partition by x.guid, x.asks order by x.src) as i
                from pg_temp.old_cards x where not x.taken) b on b.guid = a.guid and b.asks = a.asks and b.i = a.i) m
   where n.key = m.key;
  update pg_temp.old_cards o set taken = true where o.identity in (select n.identity from pg_temp.new_cards n);
  update pg_temp.new_cards n set identity = o.identity, as_key = coalesce(o.key, n.key)
    from pg_temp.old_cards o where n.identity is null and o.guid = n.guid and o.src = n.src and not o.taken;

  -- A new one takes its number, or the next that no card of the note ever had.
  update pg_temp.new_cards n set as_key = m.as_key, identity = m.as_key
    from (
      select a.key, case when used.ord is null then a.key
                         else a.guid || ':' || (used.ord + row_number() over (partition by a.guid order by a.src)) end as as_key
        from pg_temp.new_cards a
        left join lateral (
          select greatest(max(publishing.ord_of(e.key)), (select max(x.src) from pg_temp.new_cards x where x.guid = a.guid)) as ord
            from publishing.version_entries e
           where e.source_ord is not null and e.guid = a.guid
             and (e.item_id, e.version) <> (of_item, of_version)
          having bool_or(e.key = a.key or e.identity = a.key)) used on true
       where a.identity is null) m
   where n.key = m.key;

  -- (in two steps: two cards of a note may change places)
  update publishing.version_entries e set key = '@moving ' || e.key, identity = '@moving ' || e.key
    from pg_temp.new_cards n
   where e.item_id = of_item and e.version = of_version and e.key = n.key and (n.as_key, n.identity) <> (e.key, e.identity);
  update publishing.version_entries e set key = n.as_key, identity = n.identity
    from pg_temp.new_cards n
   where e.item_id = of_item and e.version = of_version and e.key = '@moving ' || n.key;
end $$;

-- What a new version is compared with to know its notes: what is on the site, or the last that was; before that, the last upload.
create function publishing.known_version(of_item text, of_version integer) returns integer
language sql stable set search_path = '' as $$
  select coalesce(
    (select i.live_version from publishing.items i where i.id = of_item),
    (select p.to_version from publishing.publication_items p where p.item_id = of_item and p.to_version is not null
      order by p.publication_id desc limit 1),
    of_version - 1)
$$;

create or replace function publishing.match_notes(of_item text, of_version integer) returns void
language plpgsql set search_path = '' as $$
declare
  links jsonb;
  base constant integer := publishing.known_version(of_item, of_version);
begin
  perform publishing.match_cards(of_item, of_version, '{}');
  drop table if exists pg_temp.strange;
  create temp table strange on commit drop as
    with mine as (
      select e.version, e.guid, e.code, e.hash from publishing.version_entries e
       where e.item_id = of_item and e.version in (of_version, base) and e.guid is not null and e.source_ord is null
    )
    select m.version = of_version as new, m.guid, m.code, publishing.looks(p.body) as looks
      from mine m join publishing.parts p on p.hash = m.hash
     where not exists (select from mine o where o.version <> m.version and o.guid = m.guid)
       and exists (select from mine o where o.version <> m.version);
  -- (one that was on the site, here or in another deck, already has its identity)
  delete from pg_temp.strange s where s.new and exists (
    select from publishing.version_entries e
     where e.item_id = of_item and e.version = of_version and e.source_ord is not null
       and e.guid = s.guid and e.identity <> e.key
    union all
    select from publishing.version_entries e join publishing.publication_items p on p.item_id = e.item_id and p.to_version = e.version
     where e.guid = s.guid);
  -- (nor is one that another card of this version already continues)
  delete from pg_temp.strange s where not s.new and exists (
    select from publishing.version_entries o join publishing.version_entries e on e.identity = o.identity
     where o.item_id = of_item and o.version = base and o.guid = s.guid and o.source_ord is not null
       and e.item_id = of_item and e.version = of_version);

  select coalesce(jsonb_object_agg(a.guid, b.guid), '{}') into links
    from pg_temp.strange a join pg_temp.strange b on b.code = a.code
   where a.new and not b.new
     and 1 = (select count(*) from pg_temp.strange x where x.new and x.code = a.code)
     and 1 = (select count(*) from pg_temp.strange x where not x.new and x.code = a.code);
  if links <> '{}' then perform publishing.match_cards(of_item, of_version, links); end if;

  insert into publishing.version_questions (item_id, version, key, old_key)
    select of_item, of_version, a.guid, b.guid
      from pg_temp.strange a join pg_temp.strange b on b.looks = a.looks
     where a.new and not b.new and not links ? a.guid and b.guid not in (select l.value from jsonb_each_text(links) l)
       and 1 = (select count(*) from pg_temp.strange x where x.new and x.looks = a.looks)
       and 1 = (select count(*) from pg_temp.strange x where not x.new and x.looks = a.looks);
  -- What was already answered of the same two notes is not asked again.
  update publishing.version_questions q set answer = b.answer, answered_at = b.answered_at
    from publishing.version_questions b
   where q.item_id = of_item and q.version = of_version and b.item_id = of_item and b.version < of_version
     and b.key = q.key and b.old_key = q.old_key and b.answer is not null;
  select coalesce(jsonb_object_agg(q.key, q.old_key), '{}') into links from publishing.version_questions q
   where q.item_id = of_item and q.version = of_version and q.answer = 'same';
  if links <> '{}' then perform publishing.match_cards(of_item, of_version, links); end if;
end $$;

create or replace function publishing.deck_summary(of_item text, of_version integer, live integer) returns jsonb
language sql stable set search_path = '' as $$
  with sides as (
    select e.*, c.body - 'position' as card, n.body - 'index' as note, e.version = of_version as new,
           (c.body ->> 'position')::integer as turn
      from publishing.version_entries e join publishing.parts c on c.hash = e.hash
      left join publishing.version_entries ne on ne.item_id = e.item_id and ne.version = e.version
       and ne.guid = e.guid and ne.source_ord is null
      left join publishing.parts n on n.hash = ne.hash
     where e.item_id = of_item and e.version in (of_version, live) and e.source_ord is not null
  ), x as (
    select case when o.identity is null then 'added' when n.identity is null then 'removed'
                when (n.card, n.note) is distinct from (o.card, o.note) then 'changed' else 'same' end as change,
           -- The cards that stay come out in another order.
           n.identity is not null and o.identity is not null
             and row_number() over (partition by n.identity is null or o.identity is null order by n.turn, n.identity)
              <> row_number() over (partition by n.identity is null or o.identity is null order by o.turn, n.identity) as moved
      from (select * from sides where new) n
      full join (select * from sides where not new) o on o.identity = n.identity
  )
  select jsonb_build_object(
      'whole', (select count(distinct e.hash) > 1 or live is null from publishing.version_entries e
                 where e.item_id = of_item and e.version in (of_version, live) and e.key = '@deck')
               or coalesce(bool_or(x.moved), false),
      'added', count(*) filter (where x.change = 'added'),
      'changed', count(*) filter (where x.change = 'changed'),
      'removed', count(*) filter (where x.change = 'removed'),
      'answers', 0)
    from x
$$;

create or replace function publishing.note_beside(of_item text, of_version integer, guid text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', n.body ->> 'code', 'front', c.body ->> 'frontHtml', 'back', c.body ->> 'backHtml')
    from publishing.version_entries e join publishing.parts n on n.hash = e.hash
    cross join lateral (
      select p.body from publishing.version_entries k join publishing.parts p on p.hash = k.hash
       where k.item_id = of_item and k.version = of_version and k.source_ord is not null and k.guid = note_beside.guid
       order by k.source_ord limit 1) c
   where e.item_id = of_item and e.version = of_version and e.guid = note_beside.guid and e.source_ord is null
$$;

create or replace function publishing.waiting() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'kind', i.kind, 'courseId', i.course_id, 'assessmentId', i.assessment_id, 'title', i.title,
           'live', i.live_version, 'withdrawnAt', i.withdrawn_at, 'withdrawnReason', i.withdrawn_reason,
           'version', v.version, 'status', v.status, 'error', v.error, 'summary', v.summary, 'warnings', v.warnings,
           'uploadedBy', v.uploaded_by, 'uploadedAt', v.uploaded_at,
           'questions', (
             select coalesce(jsonb_agg(jsonb_build_object('key', q.key,
                      'before', publishing.note_beside(i.id, (
                          select max(o.version) from publishing.version_entries o
                           where o.item_id = i.id and o.version < v.version and o.guid = q.old_key), q.old_key),
                      'after', publishing.note_beside(i.id, v.version, q.key)) order by q.key), '[]')
               from publishing.version_questions q
              where q.item_id = i.id and q.version = v.version and q.answer is null))
           order by i.course_id nulls first, i.assessment_id nulls first, i.kind, i.position, i.title), '[]')
    from publishing.items i
    join lateral (select * from publishing.item_versions x where x.item_id = i.id order by x.version desc limit 1) v on true
   where v.version > coalesce((select max(p.to_version) from publishing.publication_items p where p.item_id = i.id), 0)
     and not (v.status = 'ready' and i.live_version is not null and publishing.changes_nothing(v.summary))
$$;

create or replace function publishing.changes(of_item text, of_version integer, after integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with item as (
    select i.kind, v.base_version as base from publishing.items i
      join publishing.item_versions v on v.item_id = i.id and v.version = of_version where i.id = of_item
  ), entries as (
    select e.version = of_version as new, e.identity, e.key, e.code, e.position, e.source_ord is not null as card, p.body,
           n.body - 'index' as note
      from item, publishing.version_entries e join publishing.parts p on p.hash = e.hash
      left join publishing.version_entries ne on e.source_ord is not null and ne.item_id = e.item_id and ne.version = e.version
       and ne.guid = e.guid and ne.source_ord is null
      left join publishing.parts n on n.hash = ne.hash
     where e.item_id = of_item and e.version in (of_version, item.base)
       -- (a note's changes are told by its cards)
       and not (publishing.is_deck(item.kind) and e.guid is not null and e.source_ord is null)
  ), compared as (
    select coalesce(n.key, o.key) as key, coalesce(n.code, o.code) as code, coalesce(n.card, o.card) as card,
           case when o.key is null then 'added' when n.key is null then 'removed' else 'changed' end as change,
           o.body as before, n.body as after, o.note as note_before, n.note as note_after,
           row_number() over (order by coalesce(n.position, o.position), n.key is null, coalesce(n.key, o.key)) as place
      from (select * from entries where new) n full join (select * from entries where not new) o on o.identity = n.identity
     where o.key is null or n.key is null or (n.body - 'position', n.note) is distinct from (o.body - 'position', o.note)
  ), page as (
    select * from compared c where changes.after is null or c.place > changes.after order by c.place limit 21
  )
  select jsonb_build_object('changes', coalesce(jsonb_agg(jsonb_build_object(
             'key', x.key, 'code', x.code, 'change', x.change,
             'before', publishing.shown(item.kind, x.card, x.before, x.note_before),
             'after', publishing.shown(item.kind, x.card, x.after, x.note_after)) order by x.place), '[]'),
           'next', case when (select count(*) from page) > 20 then max(x.place) end)
    from item left join (select * from page order by place limit 20) x on true
   group by item.kind
  having count(x.key) > 0
  union all
  select '{"changes": [], "next": null}' where not exists (select from page)
$$;

create or replace function publishing.entries(of_item text, q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with newest as (
    select max(v.version) as version from publishing.item_versions v where v.item_id = of_item
  ), found as (
    select e.identity, e.key, e.code, e.position, p.body, n.body as note
      from newest join publishing.version_entries e on e.item_id = of_item and e.version = newest.version
      join publishing.parts p on p.hash = e.hash
      left join publishing.version_entries ne on e.source_ord is not null and ne.item_id = e.item_id and ne.version = e.version
       and ne.guid = e.guid and ne.source_ord is null
      left join publishing.parts n on n.hash = ne.hash
     where left(e.key, 1) <> '@' or e.source_ord is not null
  ), matches as (
    select f.*, left(coalesce(f.note -> 'index' ->> 'front', f.body ->> 'prompt', f.body ->> 'text', f.body ->> 'name', ''), 200) as text
      from found f
     where strpos(lower(coalesce(f.code, f.key)), lower(btrim(q))) > 0
        or strpos(publishing.plain(coalesce(f.note -> 'fields', f.body)::text), publishing.plain(btrim(q))) > 0
     order by f.position limit 20
  ), versions as (
    select x.*, lag(x.hash) over (partition by x.identity order by x.version) as before from (
      -- (a card that only changed its place among the new ones did not change)
      select m.identity, v.version, v.uploaded_at, md5((p.body - 'position')::text || coalesce((n.body - 'index')::text, '')) as hash
      from matches m join publishing.item_versions v on v.item_id = of_item
      left join publishing.version_entries e on e.item_id = of_item and e.version = v.version and e.identity = m.identity
      left join publishing.version_entries ne on e.source_ord is not null and ne.item_id = of_item and ne.version = v.version
       and ne.guid = e.guid and ne.source_ord is null
      left join publishing.parts p on p.hash = e.hash left join publishing.parts n on n.hash = ne.hash) x
  )
  select coalesce(jsonb_agg(jsonb_build_object('key', m.key, 'code', m.code, 'text', m.text, 'history', (
             select jsonb_agg(jsonb_build_object('version', x.version, 'at', x.uploaded_at, 'change',
                      case when x.hash is null then 'removed' when x.before is null then 'added' else 'changed' end)
                      order by x.version desc)
               from versions x where x.identity = m.identity and x.hash is distinct from x.before))
           order by m.position), '[]')
    from matches m
$$;

-- (where a piece goes is of what is on the site: an upload does not move it)
create or replace function publishing.keep_version(p jsonb) returns jsonb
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
  on conflict (id) do update set 
    course_id = case when i.live_version is null then excluded.course_id else i.course_id end,
    assessment_id = case when i.live_version is null then excluded.assessment_id else i.assessment_id end,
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

-- (a deck above several is as the newest of them says, whichever goes out)
create or replace function publishing.write_decks(pub bigint) returns void
language plpgsql set search_path = '' as $$
begin
  drop table if exists pg_temp.live;
  create temp table live on commit drop as
    select e.item_id, e.key, e.source_ord, e.hash, e.deck_id
      from publishing.publication_items p join publishing.items i on i.id = p.item_id and publishing.is_deck(i.kind)
      join publishing.version_entries e on e.item_id = p.item_id and e.version = p.to_version
     where p.publication_id = pub;

  perform public.save_anki_catalog(jsonb_build_object('noteTypes', '[]'::jsonb, 'presets', '[]'::jsonb, 'decks', x.decks))
    from (select jsonb_agg(newest.d) as decks from (
            select distinct on (d ->> 'id') d
              from publishing.items i join publishing.item_versions v on v.item_id = i.id and v.version = i.live_version
              join publishing.version_entries e on e.item_id = i.id and e.version = i.live_version and e.key = '@deck'
              join publishing.parts p on p.hash = e.hash, jsonb_array_elements(p.body -> 'decks') d
             where d ->> 'id' in (select m ->> 'id' from pg_temp.live l join publishing.parts q on q.hash = l.hash,
                                         jsonb_array_elements(q.body -> 'decks') m where l.key = '@deck')
             order by d ->> 'id', v.uploaded_at desc, i.id) newest) x
   where x.decks is not null;

  insert into public.anki_notes as n (guid, note_type_id, fields, tags, code, version, created_at, hash, updated_at)
  select distinct on (p.body ->> 'guid') p.body ->> 'guid', p.body ->> 'noteTypeId', p.body -> 'fields',
         array(select jsonb_array_elements_text(p.body -> 'tags')), p.body ->> 'code', (p.body ->> 'version')::integer,
         (p.body ->> 'createdAt')::timestamptz, l.hash, now()
    from pg_temp.live l join publishing.parts p on p.hash = l.hash
   where l.key like '@note %' and l.source_ord is null
     and not exists (select from public.anki_notes o where o.guid = p.body ->> 'guid' and o.hash = l.hash)
   order by p.body ->> 'guid', l.item_id
  on conflict (guid) do update set
    note_type_id = excluded.note_type_id, fields = excluded.fields, tags = excluded.tags, code = excluded.code,
    version = excluded.version, created_at = excluded.created_at, hash = excluded.hash, updated_at = now();

  insert into public.anki_cards as c
    (note_guid, ord, deck_id, front_html, back_html, sort_field, priority, position, region, source)
  select publishing.guid_of(l.key), publishing.ord_of(l.key), l.deck_id, p.body ->> 'frontHtml', p.body ->> 'backHtml',
         coalesce(p.body ->> 'sortField', ''), (p.body ->> 'priority')::smallint, (p.body ->> 'position')::integer,
         p.body ->> 'region', p.body ->> 'source'
    from pg_temp.live l join publishing.parts p on p.hash = l.hash
   where l.source_ord is not null
  on conflict (note_guid, ord) do update set
    deck_id = excluded.deck_id, front_html = excluded.front_html, back_html = excluded.back_html,
    sort_field = excluded.sort_field, priority = excluded.priority, position = excluded.position,
    region = excluded.region, source = excluded.source
   where (c.deck_id, c.front_html, c.back_html, c.sort_field, c.priority, c.position, c.region, c.source)
         is distinct from (excluded.deck_id, excluded.front_html, excluded.back_html, excluded.sort_field, excluded.priority,
                           excluded.position, excluded.region, excluded.source);

  -- (the triggers of the cards number each one that moves or leaves)
  delete from public.anki_cards c using pg_temp.gone g
   where c.note_guid = publishing.guid_of(g.key) and c.ord = publishing.ord_of(g.key)
     and not exists (select from publishing.card_owners o where o.key = g.key);
  delete from public.anki_notes n
   where n.guid in (select publishing.guid_of(g.key) from pg_temp.gone g)
     and not exists (select from public.anki_cards c where c.note_guid = n.guid);
  update public.anki_card_changes c set to_guid = publishing.guid_of(k.to_key), to_ord = publishing.ord_of(k.to_key)
    from pg_temp.gone g join publishing.card_changes k on k.key = g.key
   where c.note_guid = publishing.guid_of(g.key) and c.ord = publishing.ord_of(g.key)
     and (c.to_guid, c.to_ord) is distinct from (publishing.guid_of(k.to_key), publishing.ord_of(k.to_key));
  update public.anki_card_changes c set to_guid = null, to_ord = null from pg_temp.live l
   where c.to_guid is not null and l.source_ord is not null
     and c.note_guid = publishing.guid_of(l.key) and c.ord = publishing.ord_of(l.key);

  loop
    delete from public.anki_decks d
     where not exists (select from public.anki_cards c where c.deck_id = d.id)
       and not exists (select from public.anki_decks x where x.parent = d.id);
    exit when not found;
  end loop;
end $$;

-- Reading everything the site has, to adopt one piece, is only for one that is there.
create function publishing.is_on_site(kind text, id text) returns boolean
language sql stable set search_path = '' as $$
  select case is_on_site.kind
    when 'note' then exists (select from public.notes n where n.id = is_on_site.id)
    when 'quiz' then exists (select from public.quizzes q where q.id = is_on_site.id)
    when 'course' then exists (select from public.courses c where c.id = is_on_site.id)
    when 'card_design' then exists (select from public.anki_note_types)
    when 'curriculum' then exists (select from public.curriculum)
    else exists (select from public.anki_cards c where c.deck_id = is_on_site.id) end
$$;

create or replace function publishing.add_version(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item constant text := (p ->> 'kind') || ':' || (p -> 'document' ->> 'id');
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));
  if not exists (select from publishing.items i where i.id = item)
     and publishing.is_on_site(p ->> 'kind', p -> 'document' ->> 'id') then
    perform publishing.adopt(p ->> 'by', coalesce(item, ''));
  end if;
  if p ->> 'kind' = 'card_design' then
    return publishing.keep_version(jsonb_set(p, '{document}', publishing.whole_design(p -> 'document', p ? 'partial')));
  end if;
  return publishing.keep_version(p);
end $$;

-- What each piece changed when it went out: the version is compared again later with something else.
alter table publishing.publication_items add column summary jsonb;

create or replace function publishing.history(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  with happened as (
    select b.published_at as at, 'p' || lpad(b.id::text, 12, '0') || x.item_id as key, x.action, x.item_id, b.published_by as by,
           coalesce(x.to_version, x.from_version) as version, x.from_version, x.reason, b.id as publication, x.summary as told
      from publishing.publications b join publishing.publication_items x on x.publication_id = b.id
    union all
    select v.uploaded_at, 'u' || lpad(v.version::text, 12, '0') || v.item_id, 'upload', v.item_id, v.uploaded_by,
           v.version, null, null, null, null
      from publishing.item_versions v
  ), page as (
    select h.*, i.kind, i.title, i.course_id, i.assessment_id,
           case when h.publication is null or h.from_version is null then v.summary else h.told end as summary,
           to_char(h.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as stamp
      from happened h join publishing.items i on i.id = h.item_id
      join publishing.item_versions v on v.item_id = h.item_id and v.version = h.version
     where (p ->> 'kind' is null or i.kind = p ->> 'kind')
       and (p ->> 'course' is null or i.course_id = p ->> 'course')
       and (p ->> 'from' is null or h.at >= (p ->> 'from')::timestamp at time zone 'America/Santiago')
       and (p ->> 'until' is null or h.at < (p ->> 'until')::timestamp at time zone 'America/Santiago')
       and (p ->> 'q' is null or strpos(publishing.plain(i.title), publishing.plain(p ->> 'q')) > 0
            or strpos(lower(i.id), lower(p ->> 'q')) > 0)
       and (p ->> 'before' is null
            or (h.at, h.key) < (split_part(p ->> 'before', ' ', 1)::timestamptz,
                                substr(p ->> 'before', strpos(p ->> 'before', ' ') + 1)))
     order by h.at desc, h.key desc limit 51
  )
  select jsonb_build_object(
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('at', x.stamp, 'action', x.action, 'item', x.item_id, 'kind', x.kind, 'title', x.title,
               'courseId', x.course_id, 'assessmentId', x.assessment_id, 'version', x.version, 'from', x.from_version,
               'by', x.by, 'reason', x.reason, 'publication', x.publication, 'summary', x.summary)
               order by x.at desc, x.key desc)
        from (select * from page order by at desc, key desc limit 50) x), '[]'),
    'next', (select x.stamp || ' ' || x.key from page x where (select count(*) from page) > 50
              order by x.at desc, x.key desc offset 49 limit 1))
$$;

alter function publishing.publish(jsonb, text, text) rename to write_publication;

-- Publishes, restores or withdraws: each piece goes to where that version says, and the card browser of where it was is
-- written again too.
create function publishing.publish(batch jsonb, by_whom text, why text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  pub bigint;
  places text[];
  place text;
  told jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));
  select array_agg(distinct i.assessment_id) into places from jsonb_array_elements(batch) x
    join publishing.items i on i.id = x ->> 'id' and i.live_version is not null and publishing.is_deck(i.kind);
  select jsonb_object_agg(v.item_id, v.summary) into told from jsonb_array_elements(batch) x
    join publishing.item_versions v on v.item_id = x ->> 'id' and v.version = (x ->> 'to')::integer
   where v.base_version is not distinct from (x ->> 'from')::integer;
  update publishing.items i set course_id = t.body ->> 'courseId', assessment_id = t.body ->> 'assessmentId'
    from jsonb_array_elements(batch) x
    join publishing.version_entries e on e.item_id = x ->> 'id' and e.version = (x ->> 'to')::integer
     and e.key in ('@article', '@test', '@deck')
    join publishing.parts t on t.hash = e.hash
   where i.id = e.item_id;

  pub := publishing.write_publication(batch, by_whom, why);

  update publishing.publication_items p set summary = nullif(told -> p.item_id, 'null') where p.publication_id = pub;
  foreach place in array coalesce(places, '{}') loop
    if not exists (select from publishing.publication_items p join publishing.items i on i.id = p.item_id
                    where p.publication_id = pub and publishing.is_deck(i.kind) and i.assessment_id = place) then
      perform publishing.write_card_index(place);
    end if;
  end loop;
  -- What was going to be told of something that is no longer there.
  update public.announcements a set withdrawn_at = now(), withdrawn_by = by_whom
    from publishing.publications b
   where a.id = b.announcement_id and a.withdrawn_at is null and a.publish_at > now()
     and exists (select from publishing.publication_items o join publishing.publication_items p on p.item_id = o.item_id
                  where p.publication_id = pub and o.publication_id = b.id and o.to_version is not null)
     and not exists (select from publishing.publication_items o join publishing.items i on i.id = o.item_id
                      where o.publication_id = b.id and i.live_version >= o.to_version);
  return pub;
end $$;

-- The API's own limit is for reading: these write whole decks.
alter function publishing.add_version(jsonb) set statement_timeout = '30s';
alter function publishing.answer(text, integer, text, text) set statement_timeout = '30s';
alter function publishing.publish(jsonb, text, text) set statement_timeout = '30s';
alter function publishing.publish_with_news(jsonb, text, text, jsonb) set statement_timeout = '30s';

revoke all on all functions in schema publishing from public;
revoke execute on all functions in schema publishing from service_role;
grant execute on function publishing.add_version(jsonb), publishing.publish(jsonb, text, text), publishing.adopt(text, text),
  publishing.last_publication(), publishing.answer(text, integer, text, text), publishing.card_index(text, text),
  publishing.waiting(), publishing.history(jsonb), publishing.item(text), publishing.changes(text, integer, integer),
  publishing.entries(text, text), publishing.publish_with_news(jsonb, text, text, jsonb) to service_role;
