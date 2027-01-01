-- Automatically resolves open content reports when their piece is published in AWS (4.4).
create or replace function panel.resolve_reports_for_pieces(piece_ids text[])
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_closed integer := 0;
  v_row record;
  v_res_id uuid;
  v_updated integer;
begin
  if piece_ids is null or array_length(piece_ids, 1) is null then
    return 0;
  end if;

  for v_row in
    select distinct r.target_kind, r.target_id
      from public.content_reports r
     where r.resolution_id is null
       and (
         (r.target_kind = 'note' and exists (
           select 1 from unnest(piece_ids) p
            where p like 'note:%'
              and (r.location ->> 'path') like '%/notes/' || substring(p from 6)
         ))
         or (r.target_kind = 'quiz_question' and exists (
           select 1 from unnest(piece_ids) p
            where p like 'quiz:%'
              and r.target_id like substring(p from 6) || '/%'
         ))
         or (r.target_kind in ('card', 'gymkana_station') and exists (
           select 1 from unnest(piece_ids) p
            where (p like 'deck:%' or p like 'gymkana:%')
              and (r.location ->> 'deckId') = split_part(p, ':', 2)
         ))
       )
  loop
    insert into public.report_resolutions (target_kind, target_id, status, public_note)
    values (v_row.target_kind, v_row.target_id, 'fixed', 'Corregido y publicado en el sitio.')
    returning id into v_res_id;

    update public.content_reports
       set resolution_id = v_res_id
     where resolution_id is null
       and target_kind = v_row.target_kind
       and target_id = v_row.target_id;
    get diagnostics v_updated = row_count;
    v_closed := v_closed + v_updated;
  end loop;

  return v_closed;
end;
$$;

revoke all on function panel.resolve_reports_for_pieces(text[]) from public;
grant execute on function panel.resolve_reports_for_pieces(text[]) to service_role;
