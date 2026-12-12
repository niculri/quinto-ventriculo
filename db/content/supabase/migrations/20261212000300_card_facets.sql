-- Each gymkana card's region and source, so that its Anki mode studies only the new cards of the regions and sources
-- the student chose, and the home page and the pace count them without loading the decks.
--   * anki_cards.region and .source: the importer writes them from the note's tags and the gymkana's regions and
--     sources (the region's tag and the source's name); null outside a gymkana. save_anki_note() takes them.
--   * anki_deck() and anki_deck_detail() give them with each card that has one.
--   * anki_deck_tree() gives each deck its `facets`: for each region and source of its cards, the subtree's cards by
--     priority and the deck's exclusive and closed notes by mask, as priority_card_count and the …_notes_by_mask give
--     them for the whole deck (a note's region and source are its cards'). Null for a deck without any.
-- Additive: two columns without a default and a key more in the functions; anki_deck_tree() changes its columns, so it
-- is dropped and made again with the same privileges (the Worker that is published reads its columns by name). The
-- draft's copy of anki_cards takes the same columns first, so a draft with changes not published is kept.

alter table public.anki_cards
  add column region text check (char_length(region) between 1 and 200),
  add column source text check (char_length(source) between 1 and 200);

alter table if exists draft.anki_cards
  add column region text,
  add column source text;

CREATE OR REPLACE FUNCTION public.save_anki_note(n jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  previous text;
begin
  select hash into previous from public.anki_notes where guid = n ->> 'guid';
  if previous is not distinct from n ->> 'hash' then
    return false;
  end if;
  insert into public.anki_notes (
    guid, note_type_id, fields, tags, code, version, created_at, hash, updated_at)
  values (
    n ->> 'guid', n ->> 'noteTypeId', n -> 'fields',
    array(select jsonb_array_elements_text(coalesce(n -> 'tags', '[]'::jsonb))),
    n ->> 'code', (n ->> 'version')::integer, (n ->> 'createdAt')::timestamptz, n ->> 'hash', now())
  on conflict (guid) do update set
    note_type_id = excluded.note_type_id, fields = excluded.fields, tags = excluded.tags,
    code = excluded.code, version = excluded.version, created_at = excluded.created_at,
    hash = excluded.hash, updated_at = now();
  -- Cards: upsert by (guid, ord) and remove the ones that are gone. Never delete-and-insert all:
  -- (guid, ord) is what each user's progress points to.
  insert into public.anki_cards (
    note_guid, ord, deck_id, front_html, back_html, sort_field, priority, position, region, source)
  select n ->> 'guid', x.ord, x."deckId", x."frontHtml", x."backHtml", coalesce(x."sortField", ''), x.priority,
         x.position, x.region, x.source
    from jsonb_to_recordset(n -> 'cards') as x (
      ord smallint, "deckId" text, "frontHtml" text, "backHtml" text, "sortField" text, priority smallint,
      position integer, region text, source text)
  on conflict (note_guid, ord) do update set
    deck_id = excluded.deck_id, front_html = excluded.front_html, back_html = excluded.back_html,
    sort_field = excluded.sort_field, priority = excluded.priority, position = excluded.position,
    region = excluded.region, source = excluded.source;
  delete from public.anki_cards k
   where k.note_guid = n ->> 'guid'
     and k.ord not in (select (x ->> 'ord')::smallint from jsonb_array_elements(n -> 'cards') as x);
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.anki_deck(deck_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with recursive tree (id, depth) as (
    select d.id, 0 from public.anki_decks d where d.id = anki_deck.deck_id
    union all
    select c.id, t.depth + 1 from tree t join public.anki_decks c on c.parent = t.id
  ),
  stats as (
    select s.id, s.note_count, s.card_count from public.anki_deck_summaries() s
     where s.id in (select id from tree)
  )
  select jsonb_build_object(
    'id', d.id,
    'name', d.name,
    'description', d.description,
    'parent', d.parent,
    'courseId', d.course_id,
    'assessmentId', d.assessment_id,
    'preset', d.preset,
    'noteCount', (select note_count from stats where id = d.id),
    'cardCount', (select card_count from stats where id = d.id),
    'subdecks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'parent', s.parent, 'preset', s.preset,
               'cardCount', (select card_count from stats where id = s.id))
             order by t.depth, s.name)
        from tree t join public.anki_decks s on s.id = t.id
       where t.depth > 0), '[]'::jsonb),
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'noteGuid', k.note_guid, 'ord', k.ord, 'deckId', k.deck_id, 'code', n.code,
               'version', n.version,
               'kind', case when nt.occlusion then 'occlusion'
                            when nt.kind = 'cloze' then 'cloze' else 'basic' end,
               'text', k.sort_field, 'priority', k.priority, 'position', k.position)
             || case when k.region is null and k.source is null then '{}'::jsonb
                     else jsonb_build_object('region', k.region, 'source', k.source) end
             order by k.position nulls last, n.code nulls last, k.note_guid, k.ord)
        from public.anki_cards k
        join public.anki_notes n on n.guid = k.note_guid
        join public.anki_note_types nt on nt.id = n.note_type_id
       where k.deck_id in (select id from tree)), '[]'::jsonb)
  )
  from public.anki_decks d
  where d.id = anki_deck.deck_id;
$function$;

CREATE OR REPLACE FUNCTION public.anki_deck_detail(deck_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with recursive tree (id, depth) as (
    select d.id, 0 from public.anki_decks d where d.id = anki_deck_detail.deck_id
    union all
    select c.id, t.depth + 1 from tree t join public.anki_decks c on c.parent = t.id
  ),
  -- Each deck of the subtree with every deck below it (itself included).
  below (top, id) as (
    select t.id, t.id from tree t
    union all
    select b.top, c.id from below b join public.anki_decks c on c.parent = b.id
  ),
  card_counts as (
    select b.top as id, count(k.note_guid)::integer as card_count
      from below b left join public.anki_cards k on k.deck_id = b.id
     group by b.top
  )
  select jsonb_build_object(
    'id', d.id,
    'name', (string_to_array(d.name, '::'))[cardinality(string_to_array(d.name, '::'))],
    'fullName', d.name,
    'description', d.description,
    'courseId', d.course_id,
    'assessmentId', d.assessment_id,
    'preset', d.preset,
    'noteCount', (select count(distinct k.note_guid)::integer from public.anki_cards k
                   where k.deck_id in (select id from tree)),
    'cardCount', (select card_count from card_counts where id = d.id),
    'subdecks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'name', (string_to_array(s.name, '::'))[cardinality(string_to_array(s.name, '::'))],
               'parentId', s.parent, 'preset', s.preset,
               'cardCount', (select card_count from card_counts where id = s.id))
             order by t.depth, s.name)
        from tree t join public.anki_decks s on s.id = t.id
       where t.depth > 0), '[]'::jsonb),
    -- The same order as anki_deck(): the new cards come in it.
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'noteGuid', k.note_guid, 'ord', k.ord, 'deckId', k.deck_id, 'code', n.code,
               'version', n.version,
               'kind', case when nt.occlusion then 'occlusion'
                            when nt.kind = 'cloze' then 'cloze' else 'basic' end,
               'text', k.sort_field, 'priority', k.priority, 'position', k.position)
             || case when k.region is null and k.source is null then '{}'::jsonb
                     else jsonb_build_object('region', k.region, 'source', k.source) end
             order by k.position nulls last, n.code nulls last, k.note_guid, k.ord)
        from public.anki_cards k
        join public.anki_notes n on n.guid = k.note_guid
        join public.anki_note_types nt on nt.id = n.note_type_id
       where k.deck_id in (select id from tree)), '[]'::jsonb),
    'presets', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'config', p.config) order by p.name)
        from public.anki_presets p), '[]'::jsonb)
  )
  from public.anki_decks d
  where d.id = anki_deck_detail.deck_id;
$function$;

drop function public.anki_deck_tree();

create function public.anki_deck_tree()
returns table (
  id text,
  name text,
  parent text,
  preset text,
  semester smallint,
  course_id text,
  assessment_id text,
  note_count integer,
  card_count integer,
  own_note_count integer,
  exclusive_note_count integer,
  closed_note_count integer,
  priority_card_count integer[],
  exclusive_notes_by_mask integer[],
  closed_notes_by_mask integer[],
  facets jsonb
)
language sql
stable
set search_path = ''
as $$
  with recursive tree (root, id) as (
    select d.id, d.id from public.anki_decks d
    union all
    select t.root, c.id from tree t join public.anki_decks c on c.parent = t.id
  ),
  cards as (
    select k.deck_id as id, count(*)::integer as cards,
           count(*) filter (where k.priority = 2)::integer as p2,
           count(*) filter (where k.priority = 3)::integer as p3
      from public.anki_cards k
     group by k.deck_id
  ),
  notes as (
    select k.note_guid, min(k.deck_id) as lo, max(k.deck_id) as hi,
           bit_or(1 << (coalesce(k.priority, 1) - 1))::integer as mask,
           max(k.region) as region, max(k.source) as source
      from public.anki_cards k
     group by k.note_guid
  ),
  exclusive as (
    select n.lo as id, count(*)::integer as notes
      from notes n
     where n.lo = n.hi
     group by n.lo
  ),
  split as (
    select distinct k.note_guid, k.deck_id, n.mask, n.region, n.source
      from public.anki_cards k
      join notes n on n.note_guid = k.note_guid and n.lo <> n.hi
  ),
  subtree as (
    select t.root as id, coalesce(sum(c.cards), 0)::integer as cards, coalesce(sum(e.notes), 0)::integer as notes,
           coalesce(sum(c.p2), 0)::integer as p2, coalesce(sum(c.p3), 0)::integer as p3
      from tree t
      left join cards c on c.id = t.id
      left join exclusive e on e.id = t.id
     group by t.root
  ),
  subtree_split as (
    select t.root as id, count(distinct s.note_guid)::integer as notes
      from tree t
      join split s on s.deck_id = t.id
     group by t.root
  ),
  split_own as (
    select s.deck_id as id, count(*)::integer as notes
      from split s
     group by s.deck_id
  ),
  -- A split note is closed for a deck of it when every deck of the note is below that one.
  closed_split as (
    select o.deck_id, o.note_guid, o.mask, o.region, o.source
      from split o
      join split x on x.note_guid = o.note_guid
      left join tree t on t.root = o.deck_id and t.id = x.deck_id
     group by o.deck_id, o.note_guid, o.mask, o.region, o.source
    having count(*) = count(t.id)
  ),
  split_closed as (
    select z.deck_id as id, count(*)::integer as notes
      from closed_split z
     group by z.deck_id
  ),
  -- The exclusive notes of each deck by mask, and the split ones closed in it (the closed notes are both).
  masks as (
    select n.lo as id, false as split, n.mask, n.region, n.source, count(*)::integer as notes
      from notes n
     where n.lo = n.hi
     group by n.lo, n.mask, n.region, n.source
    union all
    select z.deck_id, true, z.mask, z.region, z.source, count(*)::integer
      from closed_split z
     group by z.deck_id, z.mask, z.region, z.source
  ),
  -- Joined to each deck once, not looked up deck by deck: that grew with the square of the decks.
  mask_arrays as (
    select k.id,
           array_agg(coalesce(b.exclusive, 0) order by m.m) as exclusive,
           array_agg(coalesce(b.closed, 0) order by m.m) as closed
      from (select distinct x.id from masks x) k
     cross join generate_series(1, 7) m (m)
      left join (
        select x.id, x.mask, coalesce(sum(x.notes) filter (where not x.split), 0)::integer as exclusive,
               sum(x.notes)::integer as closed
          from masks x
         group by x.id, x.mask
      ) b on b.id = k.id and b.mask = m.m
     group by k.id
  ),
  -- The same, by region and source, only for the cards and notes that have one: few decks, so looked up key by key.
  faceted as (
    select k.deck_id, k.region, k.source, coalesce(k.priority, 1) as priority
      from public.anki_cards k
     where k.region is not null or k.source is not null
  ),
  facet_cards as (
    select t.root as id, f.region, f.source,
           array[count(*) filter (where f.priority = 1), count(*) filter (where f.priority = 2),
                 count(*) filter (where f.priority = 3)]::integer[] as cards
      from tree t
      join faceted f on f.deck_id = t.id
     group by t.root, f.region, f.source
  ),
  facet_notes as (
    select x.id, x.region, x.source, x.mask,
           coalesce(sum(x.notes) filter (where not x.split), 0)::integer as exclusive, sum(x.notes)::integer as closed
      from masks x
     where x.region is not null or x.source is not null
     group by x.id, x.region, x.source, x.mask
  ),
  facet_keys as (
    select c.id, c.region, c.source from facet_cards c
    union
    select n.id, n.region, n.source from facet_notes n
  ),
  facets as (
    select k.id,
           jsonb_agg(jsonb_build_object(
             'region', k.region,
             'source', k.source,
             'cards', coalesce(c.cards, array[0, 0, 0]),
             'exclusiveNotesByMask', (
               select array_agg(coalesce(n.exclusive, 0) order by m.m)
                 from generate_series(1, 7) m (m)
                 left join facet_notes n on n.id = k.id and n.mask = m.m
                  and n.region is not distinct from k.region and n.source is not distinct from k.source),
             'closedNotesByMask', (
               select array_agg(coalesce(n.closed, 0) order by m.m)
                 from generate_series(1, 7) m (m)
                 left join facet_notes n on n.id = k.id and n.mask = m.m
                  and n.region is not distinct from k.region and n.source is not distinct from k.source))
             order by k.region nulls first, k.source nulls first) as facets
      from facet_keys k
      left join facet_cards c on c.id = k.id
       and c.region is not distinct from k.region and c.source is not distinct from k.source
     group by k.id
  )
  select d.id, d.name, d.parent, d.preset, d.semester, d.course_id, d.assessment_id,
         s.notes + coalesce(ss.notes, 0),
         s.cards,
         coalesce(e.notes, 0) + coalesce(o.notes, 0),
         coalesce(e.notes, 0),
         coalesce(e.notes, 0) + coalesce(c.notes, 0),
         array[s.cards - s.p2 - s.p3, s.p2, s.p3],
         coalesce(ma.exclusive, array_fill(0, array[7])),
         coalesce(ma.closed, array_fill(0, array[7])),
         f.facets
    from public.anki_decks d
    join subtree s on s.id = d.id
    left join subtree_split ss on ss.id = d.id
    left join exclusive e on e.id = d.id
    left join split_own o on o.id = d.id
    left join split_closed c on c.id = d.id
    left join mask_arrays ma on ma.id = d.id
    left join facets f on f.id = d.id
   order by d.name collate "C";
$$;

revoke all on function public.anki_deck_tree() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on function public.anki_deck_tree() from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.anki_deck_tree() to service_role;
  end if;
end $$;

select public.rebuild_draft();
