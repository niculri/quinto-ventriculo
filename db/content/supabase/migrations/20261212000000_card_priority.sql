-- Group O of the audit's phase 1: each card's priority and where it comes out among the new cards of its assessment.
--
-- The author's Anki gives the new cards of an assessment every p1 first, then p2, then p3; inside, the decks in the
-- order of the manifest and each deck in its own order. The importer reads each card's priority from its note's
-- «Prioridad» field (one number, or one span per card) and computes that place as `position`; anki_cards keeps both,
-- save_anki_note() writes them, and anki_deck() and anki_deck_detail() give them with each card and list the cards by
-- `position` (then as before: the content imported before this has none, and keeps the order of its codes).
--
-- Additive: two columns without a default and the same functions with the same signatures; a Worker of before reads
-- the two keys more of each card and ignores them. The draft's copy of anki_cards takes the same columns first, so a
-- draft with changes not published is kept. Ends rebuilding the draft, as every migration of the content.

alter table public.anki_cards
  add column priority smallint check (priority between 1 and 3),
  add column position integer check (position >= 0);

alter table if exists draft.anki_cards
  add column priority smallint,
  add column position integer;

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
  insert into public.anki_cards (note_guid, ord, deck_id, front_html, back_html, sort_field, priority, position)
  select n ->> 'guid', x.ord, x."deckId", x."frontHtml", x."backHtml", coalesce(x."sortField", ''), x.priority,
         x.position
    from jsonb_to_recordset(n -> 'cards') as x (
      ord smallint, "deckId" text, "frontHtml" text, "backHtml" text, "sortField" text, priority smallint,
      position integer)
  on conflict (note_guid, ord) do update set
    deck_id = excluded.deck_id, front_html = excluded.front_html, back_html = excluded.back_html,
    sort_field = excluded.sort_field, priority = excluded.priority, position = excluded.position;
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

select public.rebuild_draft();
