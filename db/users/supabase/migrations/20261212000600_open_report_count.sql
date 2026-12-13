-- How many contents have open reports, for the number beside «Reportes» in the panel's menus. Additive: one function.
--   * admin_open_report_count(): the groups admin_report_queue() gives as `open` (a content with reports that have no
--     resolution), counted on the index content_reports_queue without building the queue; only for an administrator.
-- A web of before never calls it.

create function public.admin_open_report_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
begin
  perform public.require_admin_session();
  return (
    select count(*)::integer
      from (select distinct r.target_kind, r.target_id
              from public.content_reports r
             where r.resolution_id is null) g
  );
end;
$$;

revoke execute on function public.admin_open_report_count() from public, anon, authenticated;
grant execute on function public.admin_open_report_count() to authenticated;
