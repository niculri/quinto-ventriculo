-- Record when a published note's version increases so students who already studied its cards
-- get them due today once with a «Corregida» mark, without touching card_states.
-- Formatting fixes that keep the same version leave answer_changed_at unchanged; reverting to an
-- older version clears it.

alter table public.anki_notes
  add column if not exists answer_changed_at timestamptz;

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
    version = excluded.version, created_at = excluded.created_at, hash = excluded.hash, updated_at = now(),
    answer_changed_at = case
      when excluded.version is not null and n.version is not null and excluded.version > n.version then now()
      when excluded.version is not null and n.version is not null and excluded.version < n.version then null
      else n.answer_changed_at
    end;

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

create or replace function public.anki_deck_detail(deck_id text)
returns jsonb
language sql
stable
set search_path = ''
as $function$
  with recursive tree (id, depth) as (
    select d.id, 0 from public.anki_decks d where d.id = anki_deck_detail.deck_id and d.course_id is not null
    union all
    select c.id, t.depth + 1 from tree t join public.anki_decks c on c.parent = t.id
  ),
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
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'noteGuid', k.note_guid, 'ord', k.ord, 'deckId', k.deck_id, 'code', n.code,
               'version', n.version,
               'kind', case when nt.occlusion then 'occlusion'
                            when nt.kind = 'cloze' then 'cloze' else 'basic' end,
               'text', k.sort_field, 'priority', k.priority, 'position', k.position)
             || case when k.region is null and k.source is null then '{}'::jsonb
                     else jsonb_build_object('region', k.region, 'source', k.source) end
             || case when n.answer_changed_at is null then '{}'::jsonb
                     else jsonb_build_object('answerChangedAt', n.answer_changed_at) end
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

grant execute on function public.anki_deck_detail(deck_id text) to service_role;
