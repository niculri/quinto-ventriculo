-- Which notes some student has progress on, so the release review blocks a renumbered or re-GUIDed note only when
-- somebody would lose it. Additive: two functions.
--   * studied_notes(): the reading itself, for the owner (psql, as postgres: `npm run release:check`) and the service
--     role. A note counts with a card state that is not new or any row of the review log, of any student.
--   * admin_studied_notes(): the same for an administrator of the panel, like admin_deck_impact().

create function public.studied_notes(note_guids text[])
returns table (note_guid text)
language plpgsql
stable
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
begin
  -- PostgREST gives back at most 1000 rows: with more notes, some studied ones could be left out without an error.
  if note_guids is null or cardinality(note_guids) > 1000 then
    raise exception 'studied_notes: at most 1000 notes' using errcode = '22023';
  end if;
  -- No index starts with note_guid: each table is read once into a hash of its notes, never once per note asked.
  return query
    with wanted as (
      select distinct v as guid from unnest(note_guids) as v where v ~ '^[\x21-\x7e]{1,64}$'
    )
    select w.guid
      from wanted w
     where w.guid in (select distinct c.note_guid from public.card_states c where c.phase <> 'new')
        or w.guid in (select distinct l.note_guid from public.review_log l)
     order by w.guid;
end;
$$;
revoke execute on function public.studied_notes(text[]) from public, anon, authenticated;
grant execute on function public.studied_notes(text[]) to service_role;

create function public.admin_studied_notes(note_guids text[])
returns table (note_guid text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo para administradores.' using errcode = '42501';
  end if;
  return query select s.note_guid from public.studied_notes(note_guids) s;
end;
$$;
revoke execute on function public.admin_studied_notes(text[]) from public, anon;
grant execute on function public.admin_studied_notes(text[]) to authenticated, service_role;
