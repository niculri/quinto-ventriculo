-- What «Publicaciones» shows of the pieces: what waits, everything that has happened and each piece with its versions.

create index item_versions_uploaded on publishing.item_versions (uploaded_at desc);

create function publishing.plain(words text) returns text
language sql immutable set search_path = '' as $$ select translate(lower(words), 'áéíóúüñ', 'aeiouun') $$;

create function publishing.changes_nothing(summary jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(not (summary ->> 'whole')::boolean and (summary ->> 'added')::integer = 0
                  and (summary ->> 'changed')::integer = 0 and (summary ->> 'removed')::integer = 0, false)
$$;

-- A note as the panel shows it beside another: its code, what its first card asks and its images.
create function publishing.note_beside(of_item text, of_version integer, guid text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', n.body ->> 'code', 'front', c.body ->> 'frontHtml', 'back', c.body ->> 'backHtml')
    from publishing.version_entries e join publishing.parts n on n.hash = e.hash
    cross join lateral (
      select p.body from publishing.version_entries k join publishing.parts p on p.hash = k.hash
       where k.item_id = of_item and k.version = of_version and k.source_ord is not null
         and starts_with(k.key, note_beside.guid || ':') and publishing.guid_of(k.key) = note_beside.guid
       order by k.source_ord limit 1) c
   where e.item_id = of_item and e.version = of_version and e.key = '@note ' || note_beside.guid
$$;

create function publishing.waiting() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'kind', i.kind, 'courseId', i.course_id, 'assessmentId', i.assessment_id, 'title', i.title,
           'live', i.live_version, 'withdrawnAt', i.withdrawn_at, 'withdrawnReason', i.withdrawn_reason,
           'version', v.version, 'status', v.status, 'error', v.error, 'summary', v.summary, 'warnings', v.warnings,
           'uploadedBy', v.uploaded_by, 'uploadedAt', v.uploaded_at,
           'questions', (
             select coalesce(jsonb_agg(jsonb_build_object('key', q.key,
                      'before', publishing.note_beside(i.id, v.version - 1, q.old_key),
                      'after', publishing.note_beside(i.id, v.version, q.key)) order by q.key), '[]')
               from publishing.version_questions q
              where q.item_id = i.id and q.version = v.version and q.answer is null))
           order by i.course_id nulls first, i.assessment_id nulls first, i.kind, i.position, i.title), '[]')
    from publishing.items i
    join lateral (select * from publishing.item_versions x where x.item_id = i.id order by x.version desc limit 1) v on true
   where v.version > coalesce((select max(p.to_version) from publishing.publication_items p where p.item_id = i.id), 0)
     and not (v.status = 'ready' and i.live_version is not null and publishing.changes_nothing(v.summary))
$$;

-- p: {kind, course, from, until, q, before}, all optional; `before` is the `next` of the page before.
create function publishing.history(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  with happened as (
    select b.published_at as at, 'p' || lpad(b.id::text, 12, '0') || x.item_id as key, x.action, x.item_id, b.published_by as by,
           coalesce(x.to_version, x.from_version) as version, x.from_version, x.reason, b.id as publication
      from publishing.publications b join publishing.publication_items x on x.publication_id = b.id
    union all
    select v.uploaded_at, 'u' || lpad(v.version::text, 12, '0') || v.item_id, 'upload', v.item_id, v.uploaded_by,
           v.version, null, null, null
      from publishing.item_versions v
  ), page as (
    select h.*, i.kind, i.title, i.course_id, i.assessment_id, v.summary,
           to_char(h.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as stamp
      from happened h join publishing.items i on i.id = h.item_id
      join publishing.item_versions v on v.item_id = h.item_id and v.version = h.version
     where (p ->> 'kind' is null or i.kind = p ->> 'kind')
       and (p ->> 'course' is null or i.course_id = p ->> 'course')
       and (p ->> 'from' is null or h.at >= (p ->> 'from')::timestamptz)
       and (p ->> 'until' is null or h.at < (p ->> 'until')::timestamptz)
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

create function publishing.item(of_item text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'courseId', i.course_id,
           'assessmentId', i.assessment_id, 'live', i.live_version, 'withdrawnAt', i.withdrawn_at,
           'withdrawnReason', i.withdrawn_reason, 'versions', (
             select jsonb_agg(jsonb_build_object('version', v.version, 'base', v.base_version, 'status', v.status,
                      'error', v.error, 'summary', v.summary, 'warnings', v.warnings, 'uploadedBy', v.uploaded_by,
                      'uploadedAt', v.uploaded_at, 'published', (
                        select coalesce(jsonb_agg(jsonb_build_object('at', b.published_at, 'by', b.published_by, 'action', x.action,
                                 'reason', x.reason) order by b.id desc), '[]')
                          from publishing.publication_items x join publishing.publications b on b.id = x.publication_id
                         where x.item_id = i.id and coalesce(x.to_version, x.from_version) = v.version))
                      order by v.version desc)
               from publishing.item_versions v where v.item_id = i.id))
    from publishing.items i where i.id = of_item
$$;

-- A part as the panel shows it: of a card, its two sides; of the rest, what the importer sent.
create function publishing.shown(of_kind text, card boolean, body jsonb, note jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when body is null then null
              when card then jsonb_build_object('front', body ->> 'frontHtml', 'back', body ->> 'backHtml')
              when of_kind = 'note' and body ? 'text' then jsonb_build_object('title', body ->> 'title', 'text', body ->> 'text')
              else body - array['html', 'toc', 'sections', 'decks'] end
$$;

-- Twenty changes of a version from what was live when it was prepared, in the piece's order. `after`: the last one's place.
create function publishing.changes(of_item text, of_version integer, after integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with item as (
    select i.kind, v.base_version as base from publishing.items i
      join publishing.item_versions v on v.item_id = i.id and v.version = of_version where i.id = of_item
  ), entries as (
    select e.version = of_version as new, e.identity, e.key, e.code, e.position, e.source_ord is not null as card, p.body,
           n.body - 'index' as note
      from item, publishing.version_entries e join publishing.parts p on p.hash = e.hash
      left join publishing.version_entries ne on e.source_ord is not null and ne.item_id = e.item_id and ne.version = e.version
       and ne.key = '@note ' || publishing.guid_of(e.key)
      left join publishing.parts n on n.hash = ne.hash
     where e.item_id = of_item and e.version in (of_version, item.base)
       -- (a note's changes are told by its cards)
       and not (publishing.is_deck(item.kind) and e.key like '@note %' and e.source_ord is null)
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

-- The cards or questions of a piece with that code or that text, and in which versions each one changed.
create function publishing.entries(of_item text, q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with newest as (
    select max(v.version) as version from publishing.item_versions v where v.item_id = of_item
  ), found as (
    select e.identity, e.key, e.code, e.position, p.body, n.body as note
      from newest join publishing.version_entries e on e.item_id = of_item and e.version = newest.version
      join publishing.parts p on p.hash = e.hash
      left join publishing.version_entries ne on e.source_ord is not null and ne.item_id = e.item_id and ne.version = e.version
       and ne.key = '@note ' || publishing.guid_of(e.key)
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
       and ne.key = '@note ' || publishing.guid_of(e.key)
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

-- An announcement of the material is no longer of a release: it is of what was published with it.
alter table public.announcements drop constraint announcements_check;

-- publish(), and in the same go what the students are told of it.
create function publishing.publish_with_news(batch jsonb, by_whom text, why text, news jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  pub constant bigint := publishing.publish(batch, by_whom, why);
  told bigint;
begin
  if news is null then return pub; end if;
  insert into public.announcements (kind, title, body, items, created_by, publish_at)
  select case when bool_or(p.from_version is null) then 'new' else 'update' end, news ->> 'title', news ->> 'body', (
           select coalesce(jsonb_agg(jsonb_build_object('courseId', x.course_id, 'assessmentId', x.assessment_id)), '[]')
             from (select distinct i.course_id, i.assessment_id
                     from publishing.publication_items o join publishing.items i on i.id = o.item_id
                    where o.publication_id = pub and i.course_id is not null and i.live_version is not null
                    order by 1, 2 limit 30) x),
         by_whom, now() + interval '30 minutes'
    from publishing.publication_items p where p.publication_id = pub
  returning id into told;
  update publishing.publications b set announcement_id = told where b.id = pub;
  return pub;
end $$;

revoke all on all functions in schema publishing from public;
revoke execute on all functions in schema publishing from service_role;
grant execute on function publishing.add_version(jsonb), publishing.publish(jsonb, text, text), publishing.adopt(text, text),
  publishing.last_publication(), publishing.answer(text, integer, text, text), publishing.card_index(text, text),
  publishing.waiting(), publishing.history(jsonb), publishing.item(text), publishing.changes(text, integer, integer),
  publishing.entries(text, text), publishing.publish_with_news(jsonb, text, text, jsonb) to service_role;
