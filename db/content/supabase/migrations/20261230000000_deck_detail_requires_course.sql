-- Refuse root and semester decks inside anki_deck_detail so the RPC never aggregates every card of the site.
create or replace function public.anki_deck_detail(deck_id text)
returns jsonb
language sql
stable
set search_path to ''
as $function$
  with recursive tree (id, depth) as (
    select d.id, 0 from public.anki_decks d where d.id = anki_deck_detail.deck_id and d.course_id is not null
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
  where d.id = anki_deck_detail.deck_id and d.course_id is not null;
$function$;

select public.rebuild_draft();
