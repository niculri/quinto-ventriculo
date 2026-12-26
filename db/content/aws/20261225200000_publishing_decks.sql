-- «Publicaciones»: the decks and gymkanas (a piece is a deck with cards), what all of them share (the note types and the
-- configurations) and the curriculum. A deck's parts are '@deck', a '@note <guid>' for each note and a '<guid>:<ord>' for each card.

alter table public.anki_card_changes
  add column to_guid text, add column to_ord smallint; -- the card that takes its progress

create index version_entries_key on publishing.version_entries (key text_pattern_ops);

-- The card browser's index of each assessment, by the hash in its address: a page open since before a publication still asks
-- for the one it knew.
create table publishing.card_indexes (
  assessment_id text not null,
  hash text not null,
  body text not null,
  replaced_at timestamptz,
  primary key (assessment_id, hash)
);
alter table publishing.card_indexes enable row level security;

-- For the decks that are already on the site: what the index files in the image store say of each note ('@note <guid>') and of
-- each gymkana ('@gymkana <deck>'), which only the importer knew.
create table publishing.site_index (key text primary key, body jsonb not null);
alter table publishing.site_index enable row level security;

create function publishing.is_deck(kind text) returns boolean
language sql immutable set search_path = '' as $$ select kind in ('deck', 'gymkana') $$;

create function publishing.guid_of(card_key text) returns text
language sql immutable set search_path = '' as $$ select left(card_key, -strpos(reverse(card_key), ':')) $$;

create function publishing.ord_of(card_key text) returns smallint
language sql immutable set search_path = '' as $$
  select right(card_key, strpos(reverse(card_key), ':') - 1)::smallint
$$;

create function publishing.split_deck(doc jsonb)
returns table (key text, "position" integer, code text, body jsonb)
language sql stable set search_path = '' as $$
  select '@deck', 0, null::text, jsonb_strip_nulls(doc - array['notes', 'position'])
  union all
  select '@note ' || (n.v ->> 'guid'), n.i::integer, n.v ->> 'code', jsonb_strip_nulls(n.v - 'cards')
    from jsonb_array_elements(doc -> 'notes') with ordinality as n (v, i)
  union all
  select (n.v ->> 'guid') || ':' || (c.v ->> 'ord'), (n.i * 10000 + (c.v ->> 'ord')::integer)::integer, n.v ->> 'code',
         jsonb_strip_nulls(c.v - 'ord')
    from jsonb_array_elements(doc -> 'notes') with ordinality as n (v, i),
         jsonb_array_elements(n.v -> 'cards') as c (v)
$$;

-- What each number of a note asks: {"0": "…"}. Empty for one that is neither a cloze nor an occlusion.
create function publishing.asks(note jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when note -> 'index' ->> 'kind' in ('cloze', 'occlusion')
              then public.release_cloze_signature(note -> 'fields', note -> 'index' ->> 'kind' = 'occlusion')
              else '{}' end
$$;

-- What makes two notes look like the same one when their codes do not say so.
create function publishing.looks(note jsonb) returns text
language sql immutable set search_path = '' as $$
  select concat_ws('|', note -> 'index' ->> 'kind', lower(note -> 'index' ->> 'front'), note -> 'index' ->> 'thumb')
   where coalesce(note -> 'index' ->> 'front', '') <> ''
$$;

-- Gives each card of a version the identity it had: the one with its number, unless what that number asked is now in another
-- one. links: {"<guid>": "<the guid it had>"}. Rewrites the keys: a number that already meant another card is not used again.
create function publishing.match_cards(of_item text, of_version integer, links jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  drop table if exists pg_temp.new_cards;
  drop table if exists pg_temp.old_cards;
  create temp table new_cards on commit drop as
    select e.key, publishing.guid_of(e.key) as guid, e.source_ord as src, null::text as as_key, null::text as identity
      from publishing.version_entries e
     where e.item_id = of_item and e.version = of_version and e.source_ord is not null
       and (links = '{}' or links ? publishing.guid_of(e.key));

  -- Each note as it last was in this deck; one that is new here, as it is live in another.
  create temp table old_cards on commit drop as
    with guids as (
      select distinct n.guid, coalesce(links ->> n.guid, n.guid) as was from pg_temp.new_cards n
    ), here as (
      select distinct on (e.key) e.key, e.item_id, e.version
        from publishing.version_entries e
       where e.item_id = of_item and e.version < of_version and e.key in (select '@note ' || g.was from guids g)
       order by e.key, e.version desc
    ), there as (
      select distinct on (e.key) e.key, e.item_id, e.version
        from publishing.version_entries e join publishing.items i on i.id = e.item_id and i.live_version = e.version
       where e.item_id <> of_item and publishing.is_deck(i.kind) and e.key in (select '@note ' || g.was from guids g)
         and e.key not in (select h.key from here h)
       order by e.key, e.item_id
    )
    select g.guid, c.source_ord as src, case when g.was = g.guid then c.key end as key, c.identity,
           publishing.asks(p.body) ->> c.source_ord::text as asks, false as taken
      from (select * from here union all select * from there) f
      join guids g on '@note ' || g.was = f.key
      join publishing.version_entries n on n.item_id = f.item_id and n.version = f.version and n.key = f.key
      join publishing.parts p on p.hash = n.hash
      join publishing.version_entries c on c.item_id = f.item_id and c.version = f.version and c.source_ord is not null
       and starts_with(c.key, g.was || ':') and publishing.guid_of(c.key) = g.was;
  create index on pg_temp.old_cards (guid, src);
  alter table pg_temp.new_cards add column asks text;
  update pg_temp.new_cards n set asks = publishing.asks(p.body) ->> n.src::text
    from publishing.version_entries e join publishing.parts p on p.hash = e.hash
   where e.item_id = of_item and e.version = of_version and e.key = '@note ' || n.guid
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
           where e.source_ord is not null and starts_with(e.key, a.guid || ':') and publishing.guid_of(e.key) = a.guid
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

-- The notes that came with another guid: with the same code it is the same note; one that only looks the same is asked.
create function publishing.match_notes(of_item text, of_version integer) returns void
language plpgsql set search_path = '' as $$
declare
  links jsonb;
begin
  perform publishing.match_cards(of_item, of_version, '{}');
  drop table if exists pg_temp.strange;
  create temp table strange on commit drop as
    with mine as (
      select e.version, substr(e.key, 7) as guid, e.code, e.hash from publishing.version_entries e
       where e.item_id = of_item and e.version in (of_version, of_version - 1) and e.key like '@note %'
    )
    select m.version = of_version as new, m.guid, m.code, publishing.looks(p.body) as looks
      from mine m join publishing.parts p on p.hash = m.hash
     where not exists (select from mine o where o.version <> m.version and o.guid = m.guid)
       and exists (select from mine o where o.version <> m.version);
  -- (one that is live in another deck already has its identity)
  delete from pg_temp.strange s where s.new and exists (
    select from publishing.version_entries e
     where e.item_id = of_item and e.version = of_version and e.source_ord is not null
       and starts_with(e.key, s.guid || ':') and publishing.guid_of(e.key) = s.guid and e.identity <> e.key
    union all
    select from publishing.version_entries e
     where e.key = '@note ' || s.guid and (e.item_id, e.version) <> (of_item, of_version));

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

-- What changes for who studies the deck: a card whose place among the new ones is another did not change.
create function publishing.deck_summary(of_item text, of_version integer, live integer) returns jsonb
language sql stable set search_path = '' as $$
  with sides as (
    select e.*, c.body - 'position' as card, n.body - 'index' as note, e.version = of_version as new
      from publishing.version_entries e join publishing.parts c on c.hash = e.hash
      left join publishing.version_entries ne on ne.item_id = e.item_id and ne.version = e.version
       and ne.key = '@note ' || publishing.guid_of(e.key)
      left join publishing.parts n on n.hash = ne.hash
     where e.item_id = of_item and e.version in (of_version, live) and e.source_ord is not null
  ), x as (
    select case when o.identity is null then 'added' when n.identity is null then 'removed'
                when (n.card, n.note) is distinct from (o.card, o.note) then 'changed' else 'same' end as change
      from (select * from sides where new) n
      full join (select * from sides where not new) o on o.identity = n.identity
  )
  select jsonb_build_object(
      'whole', (select count(distinct e.hash) > 1 or live is null from publishing.version_entries e
                 where e.item_id = of_item and e.version in (of_version, live) and e.key = '@deck'),
      'added', count(*) filter (where x.change = 'added'),
      'changed', count(*) filter (where x.change = 'changed'),
      'removed', count(*) filter (where x.change = 'removed'),
      'answers', 0)
    from x
$$;

-- The answer to «¿es la misma tarjeta?»: with the last one the version is ready.
create function publishing.answer(of_item text, of_version integer, note text, said text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  old text;
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));
  update publishing.version_questions q set answer = said, answered_at = now()
   where q.item_id = of_item and q.version = of_version and q.key = note and q.answer is null
  returning q.old_key into old;
  if not found then raise exception 'changed_since: %', of_item using errcode = 'P0409'; end if;
  if said = 'same' then
    perform publishing.match_cards(of_item, of_version, jsonb_build_object(note, old));
  end if;
  perform publishing.prepare_version(of_item, of_version);
  return (select v.status from publishing.item_versions v where v.item_id = of_item and v.version = of_version);
end $$;

-- publish_items() with the parts of a deck that are not cards: those have no owner.
create or replace function publishing.publish_items(batch jsonb, by_whom text, why text default null) returns bigint
language plpgsql set search_path = publishing, pg_temp as $$
declare
  pub bigint;
  bad text;
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));

  create temp table if not exists b (id text primary key, was integer, target integer) on commit drop;
  delete from b;
  insert into b select x->>'id', (x->>'from')::integer, (x->>'to')::integer from jsonb_array_elements(batch) x;

  select b.id into bad from b left join items i on i.id = b.id
   where i.id is null or i.live_version is distinct from b.was limit 1;
  if found then raise exception 'changed_since: %', bad using errcode = 'P0409'; end if;

  select b.id into bad from b left join item_versions v on v.item_id = b.id and v.version = b.target
   where b.target is not null and v.status is distinct from 'ready' limit 1;
  if found then raise exception 'not_ready: %', bad using errcode = 'P0409'; end if;

  -- A version that was never out goes only if it was compared with what is live now.
  select b.id into bad from b join item_versions v on v.item_id = b.id and v.version = b.target
   where v.base_version is distinct from b.was
     and not exists (select 1 from publication_items p where p.item_id = b.id and p.to_version = b.target) limit 1;
  if found then raise exception 'not_ready: %', bad using errcode = 'P0409'; end if;

  select b.id into bad from b join version_images m on m.item_id = b.id and m.version = b.target
    join withdrawn_images w using (image_hash) limit 1;
  if found then raise exception 'withdrawn_image: %', bad using errcode = 'P0409'; end if;

  -- A card another live item owns, unless that item is in the batch and lets it go.
  select o.item_id into bad from b join version_entries e on e.item_id = b.id and e.version = b.target and e.source_ord is not null
    join card_owners o on o.key = e.key and o.item_id <> b.id
   where not exists (select 1 from b where b.id = o.item_id) limit 1;
  if found then raise exception 'goes_with: %', bad using errcode = 'P0409'; end if;

  create temp table if not exists gone (key text primary key, identity text, deck_id text) on commit drop;
  delete from gone;
  with out as (delete from card_owners o using b where o.item_id = b.id returning o.key, o.identity, o.deck_id)
  insert into gone select * from out;
  begin
    insert into card_owners (key, item_id, identity, deck_id)
      select e.key, e.item_id, e.identity, e.deck_id
        from b join version_entries e on e.item_id = b.id and e.version = b.target and e.source_ord is not null;
  exception when unique_violation then
    -- Two of the batch bring the same card.
    select e.item_id into bad from b join version_entries e on e.item_id = b.id and e.version = b.target and e.source_ord is not null
     group by e.key, e.item_id having (select count(*) from b x join version_entries y on y.item_id = x.id and y.version = x.target
                                        where y.key = e.key) > 1 limit 1;
    raise exception 'goes_with: %', bad using errcode = 'P0409';
  end;

  -- Cards that leave, with the one that takes their progress; cards that change deck; cards that come back.
  insert into card_changes as c (key, deck_id, to_key)
    select g.key, o.deck_id, case when o.key is null then n.key end
      from gone g left join card_owners o on o.key = g.key
      left join card_owners n on n.identity = g.identity and n.key <> g.key
     where o.key is null or o.deck_id is distinct from g.deck_id
    on conflict (key) do update set deck_id = excluded.deck_id, to_key = excluded.to_key,
      change_id = nextval('card_change_seq'), changed_at = now();
  update card_changes c set deck_id = o.deck_id, to_key = null, change_id = nextval('card_change_seq'), changed_at = now()
    from card_owners o join b on b.id = o.item_id
   where c.key = o.key and c.deck_id is null;

  insert into publications (published_by) values (by_whom) returning id into pub;
  insert into publication_items (publication_id, item_id, action, from_version, to_version, reason)
    select pub, id, case when target is null then 'withdraw' when target < was then 'restore' else 'publish' end, was, target, why
      from b;
  update items i set live_version = b.target,
      withdrawn_at = case when b.target is null then now() end,
      withdrawn_reason = case when b.target is null then why end
    from b where i.id = b.id;
  -- Another version waiting on these items was compared with what was live before.
  update item_versions v set status = 'preparing', base_version = b.target
    from b where v.item_id = b.id and v.version > greatest(b.target, b.was) and v.status in ('ready','needs_answer');
  return pub;
end $$;
create index card_owners_identity on publishing.card_owners (identity);

create function publishing.write_design(doc jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.save_anki_catalog(doc || '{"decks": []}');
end $$;

-- An upload with the design of some decks says nothing of the others': those stay. One limited to some assessments (`partial`)
-- only adds, since its packages may bring an older note type than the site's.
create function publishing.whole_design(doc jsonb, partial boolean) returns jsonb
language sql stable set search_path = '' as $$
  with newest as (
    select publishing.document(v.item_id, v.version) as doc from publishing.item_versions v
     where v.item_id = 'card_design:' || (doc ->> 'id') order by v.version desc limit 1
  ), sides as (
    select doc as d, case when partial then 2 else 1 end as rank union all select n.doc, case when partial then 1 else 2 end from newest n
  ), types as (
    select distinct on (t ->> 'id') t from sides s, jsonb_array_elements(s.d -> 'noteTypes') t order by t ->> 'id', s.rank
  ), presets as (
    select distinct on (t ->> 'name') t from sides s, jsonb_array_elements(s.d -> 'presets') t order by t ->> 'name', s.rank
  )
  select doc || jsonb_build_object(
    'noteTypes', (select coalesce(jsonb_agg(t order by t ->> 'id' collate "C"), '[]') from types),
    'presets', (select coalesce(jsonb_agg(t order by t ->> 'name' collate "C"), '[]') from presets))
$$;

-- The note types and configurations that the design no longer has and no deck uses.
create function publishing.drop_unused_design() returns void
language sql set search_path = '' as $$
  with live as (
    select e.key from publishing.items i join publishing.version_entries e on e.item_id = i.id and e.version = i.live_version
     where i.kind = 'card_design'
  ), types as (
    delete from public.anki_note_types t where 'type:' || t.id not in (select key from live)
       and not exists (select from public.anki_notes n where n.note_type_id = t.id)
  )
  delete from public.anki_presets p where 'preset:' || p.name not in (select key from live)
     and not exists (select from public.anki_decks d where d.preset = p.name)
$$;

-- The rows the students read of every deck of a publication: only the ones that change are written.
create function publishing.write_decks(pub bigint) returns void
language plpgsql set search_path = '' as $$
begin
  drop table if exists pg_temp.live;
  create temp table live on commit drop as
    select e.item_id, e.key, e.source_ord, e.hash, e.deck_id
      from publishing.publication_items p join publishing.items i on i.id = p.item_id and publishing.is_deck(i.kind)
      join publishing.version_entries e on e.item_id = p.item_id and e.version = p.to_version
     where p.publication_id = pub;

  perform public.save_anki_catalog(jsonb_build_object('noteTypes', '[]'::jsonb, 'presets', '[]'::jsonb, 'decks', x.decks))
    from (select jsonb_agg(distinct d) as decks
            from pg_temp.live l join publishing.parts p on p.hash = l.hash, jsonb_array_elements(p.body -> 'decks') d
           where l.key = '@deck') x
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

-- The file the card browser reads of an assessment, as the importer used to make it.
create function publishing.write_card_index(assessment text) returns void
language plpgsql set search_path = '' as $$
declare
  whole text;
  notes integer;
  cards integer;
begin
  with rows as (
    select distinct on (n.key) '{"code": null, "version": null, "createdAt": null, "thumb": null}'::jsonb
             || (p.body - array['fields', 'index']) || (p.body -> 'index') as note,
           p.body ->> 'guid' as guid, p.body ->> 'code' as code, p.body ->> 'noteTypeId' as type
      from publishing.items i join publishing.version_entries n
        on n.item_id = i.id and n.version = i.live_version and n.key like '@note %' and n.source_ord is null
      join publishing.parts p on p.hash = n.hash
     where i.assessment_id = assessment and publishing.is_deck(i.kind)
     order by n.key, i.id
  ), mine as (
    select r.*, c.cards, c.n from rows r cross join lateral (
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('ord', k.ord, 'deckId', k.deck_id, 'position', k.position))
                       order by k.ord) as cards, count(*)::integer as n
        from public.anki_cards k join public.anki_decks d on d.id = k.deck_id
       where k.note_guid = r.guid and d.assessment_id = assessment) c
     where c.cards is not null
  )
  select jsonb_build_object('version', 1, 'assessmentId', assessment,
           'noteTypes', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'occlusion', t.occlusion,
                                  'fields', t.fields, 'templates', (select jsonb_agg(x.v -> 'name' order by x.i)
                                    from jsonb_array_elements(t.templates) with ordinality as x (v, i)),
                                  'sortField', t.sort_field) order by t.id collate "C")
                           from public.anki_note_types t where t.id in (select m.type from mine m)),
           'notes', jsonb_agg(m.note || jsonb_build_object('cards', m.cards) order by m.code collate "C" nulls last,
                                                                                     m.guid collate "C"),
           'gymkanas', coalesce((
             select jsonb_agg(p.body -> 'gymkana' order by i.id) from publishing.items i
               join publishing.version_entries e on e.item_id = i.id and e.version = i.live_version and e.key = '@deck'
               join publishing.parts p on p.hash = e.hash
              where i.assessment_id = assessment and p.body ? 'gymkana'), '[]'))::text,
         count(*), sum(m.n)
    into whole, notes, cards from mine m;

  delete from publishing.card_indexes x where x.replaced_at < now() - interval '2 days';
  if notes = 0 then
    update publishing.card_indexes x set replaced_at = now() where x.assessment_id = assessment and x.replaced_at is null;
    delete from public.anki_browse_indexes x where x.assessment_id = assessment;
    return;
  end if;
  update publishing.card_indexes x set replaced_at = now()
   where x.assessment_id = assessment and x.replaced_at is null and x.hash <> md5(whole);
  insert into publishing.card_indexes (assessment_id, hash, body) values (assessment, md5(whole), whole)
  on conflict (assessment_id, hash) do update set replaced_at = null;
  perform public.save_anki_browse_indexes(jsonb_build_object('remove', '[]'::jsonb, 'items', jsonb_build_array(
    jsonb_build_object('assessmentId', assessment, 'hash', md5(whole), 'noteCount', notes, 'cardCount', cards,
                       'bytes', octet_length(whole)))));
end $$;

create function publishing.card_index(assessment text, of_hash text) returns text
language sql stable security definer set search_path = '' as $$
  select x.body from publishing.card_indexes x where x.assessment_id = assessment and x.hash = of_hash
$$;

create function publishing.save_site_index(entries jsonb) returns integer
language sql set search_path = '' as $$
  with kept as (
    insert into publishing.site_index (key, body)
      select x ->> 'key', x -> 'body' from jsonb_array_elements(entries) x
    on conflict (key) do update set body = excluded.body returning 1)
  select count(*)::integer from kept
$$;

-- The decks, their design and the curriculum as an upload would bring them. `only_item`: that one alone.
create function publishing.decks_on_site(only_item text) returns table (kind text, id text, hash text, doc jsonb)
language sql stable set search_path = '' as $$
  with full_decks as (
    select d.*, string_to_array(d.name, '::') as levels,
           row_number() over (partition by d.assessment_id order by d.name collate "C") as place
      from public.anki_decks d where exists (select from public.anki_cards c where c.deck_id = d.id)
  )
  select 'card_design', 'shared', null::text, jsonb_build_object('id', 'shared', 'title', 'Diseño de las tarjetas', 'position', 0,
           'noteTypes', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'occlusion', t.occlusion,
                                  'fields', t.fields, 'templates', t.templates, 'css', t.css, 'sortField', t.sort_field)
                                  order by t.id collate "C") from public.anki_note_types t),
           'presets', (select jsonb_agg(jsonb_build_object('name', p.name, 'config', p.config) order by p.name collate "C")
                         from public.anki_presets p))
   where exists (select from public.anki_note_types)
  union all
  select 'curriculum', 'malla', null, jsonb_build_object('id', 'malla', 'title', 'La malla', 'position', 0,
                                                          'curriculum', c.document)
    from public.curriculum c
  union all
  select case when d.levels[5] = 'Gymkana' and cardinality(d.levels) = 5 then 'gymkana' else 'deck' end, d.id, null,
         jsonb_build_object('id', d.id, 'title', array_to_string(d.levels[5:], ' · '), 'courseId', d.course_id,
           'assessmentId', d.assessment_id, 'position', d.place,
           'gymkana', (select s.body from publishing.site_index s where s.key = '@gymkana ' || d.id),
           'decks', (
             with recursive up as (
               select a.*, 0 as depth from public.anki_decks a where a.id = d.id
               union all
               select a.*, u.depth + 1 from up u join public.anki_decks a on a.id = u.parent
             )
             select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'description', u.description, 'parentId', u.parent,
                      'semester', u.semester, 'courseId', u.course_id, 'assessmentId', u.assessment_id, 'preset', u.preset,
                      'position', u.position) order by u.depth desc) from up u),
           'notes', (
             select jsonb_agg(jsonb_build_object('guid', n.guid, 'noteTypeId', n.note_type_id, 'fields', n.fields, 'tags', n.tags,
                      'code', n.code, 'version', n.version,
                      'createdAt', to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'index', s.body,
                      'cards', k.cards) order by n.code collate "C" nulls last, n.guid collate "C")
               from (select c.note_guid, jsonb_agg(jsonb_build_object('ord', c.ord, 'deckId', c.deck_id, 'frontHtml', c.front_html,
                              'backHtml', c.back_html, 'sortField', c.sort_field, 'priority', c.priority, 'position', c.position,
                              'region', c.region, 'source', c.source) order by c.ord) as cards
                       from public.anki_cards c where c.deck_id = d.id group by c.note_guid) k
               join public.anki_notes n on n.guid = k.note_guid
               left join publishing.site_index s on s.key = '@note ' || n.guid))
    from full_decks d where only_item is null or only_item in ('deck:' || d.id, 'gymkana:' || d.id)
$$;

create or replace function public.anki_card_changes_since(since bigint, max_rows integer default 2000) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := least(greatest(coalesce(max_rows, 2000), 1), 5000);
  page jsonb;
  last_id bigint;
  more boolean;
begin
  with rows as (
    select * from public.anki_card_changes c where c.change_id > coalesce(since, 0) order by c.change_id limit n + 1
  ), firsts as (
    select * from rows order by change_id limit n
  )
  select coalesce(jsonb_agg(jsonb_build_object('noteGuid', f.note_guid, 'ord', f.ord, 'deckId', f.deck_id)
                              || case when f.to_guid is null then '{}'::jsonb
                                      else jsonb_build_object('to', jsonb_build_object(
                                        'noteGuid', f.to_guid, 'ord', f.to_ord, 'deckId', (
                                          select k.deck_id from public.anki_cards k
                                           where k.note_guid = f.to_guid and k.ord = f.to_ord))) end
                            order by f.change_id), '[]'::jsonb),
         max(f.change_id), (select count(*) from rows) > n
    into page, last_id, more
    from firsts f;
  return jsonb_build_object('changes', page, 'next', coalesce(last_id, coalesce(since, 0)),
    'latest', coalesce((select max(c.change_id) from public.anki_card_changes c), 0), 'more', more);
end $$;

revoke all on all functions in schema publishing from public;
revoke execute on all functions in schema publishing from service_role;
grant execute on function publishing.add_version(jsonb), publishing.publish(jsonb, text, text), publishing.adopt(text, text),
  publishing.last_publication(), publishing.answer(text, integer, text, text), publishing.card_index(text, text) to service_role;
