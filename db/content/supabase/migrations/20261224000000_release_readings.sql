-- What «Publicaciones» reads, kept: opening the page no longer compares the whole draft with what is published.
--
-- Measured on 24-12-2026 with the three assessments of a course in the draft: 18.6 s for the overview and 11.4 s for
-- the checks, on every visit, reading the same tables the students read. The answer only changes when the draft or the
-- published content does, and release_fingerprint() already knows when that is (release_writes and its snapshot).
--
--   * release_reading(reading) gives release_summary(), release_plate_changes() or release_check_inputs(). The first
--     call after a write computes and keeps the answer; the next ones give it back. The importer makes that first call
--     when it finishes writing the draft.
--   * An answer is good while the snapshot the fingerprint keeps is the one it was kept with. That snapshot is read
--     BEFORE computing: a write that lands meanwhile is not in it, so the answer kept is never given.
--   * It is also computed again when the functions behind it change (a migration).
--   * The marks by hand are read on every call: they change without a write to the draft.

create table public.release_readings (
  reading text primary key check (reading in ('summary', 'plates', 'inputs')),
  snap pg_snapshot not null,
  code_key text not null,
  answer jsonb not null
);
alter table public.release_readings enable row level security;
comment on table public.release_readings is
  'The answers of release_reading(), each with the snapshot of the fingerprint it is good for.';

insert into public.draft_exclusions (kind, name, reason) values
  ('table', 'release_readings', 'Review tool: the answers of «Publicaciones» kept, not content.'),
  ('function', 'release_kept_snapshot', 'Review tool: the snapshot the kept answers are good for.'),
  ('function', 'release_code_key', 'Review tool: the version of the functions behind the kept answers.'),
  ('function', 'release_reading', 'Review tool: what «Publicaciones» reads, kept.');

-- The snapshot of the fingerprint kept, or null when something was written after it (or nothing is kept).
create or replace function public.release_kept_snapshot()
 returns pg_snapshot
 language sql
 volatile security definer
 set search_path to ''
as $function$
  select c.snap
    from public.release_fingerprint_cache c
   where c.digest_key = public.release_digest_key()
     and pg_catalog.pg_snapshot_xmax(c.snap) <= pg_catalog.pg_snapshot_xmax(pg_catalog.pg_current_snapshot())
     and not exists (select from public.release_writes w where not pg_catalog.pg_visible_in_snapshot(w.xid, c.snap));
$function$;

create or replace function public.release_code_key()
 returns text
 language sql
 stable security definer
 set search_path to ''
as $function$
  select md5(string_agg(p.oid::regprocedure::text || md5(p.prosrc), ',' order by p.oid::regprocedure::text))
    from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and (starts_with(p.proname, 'release_') or p.proname = 'plate_unused_words');
$function$;

create or replace function public.release_reading(reading text)
 returns jsonb
 language plpgsql
 volatile security definer
 set search_path to ''
 set statement_timeout to '55s'
as $function$
#variable_conflict use_column
declare
  asked text := release_reading.reading;
  good_for pg_catalog.pg_snapshot;
  code text := public.release_code_key();
  found_answer jsonb;
begin
  if asked is null or asked not in ('summary', 'plates', 'inputs') then
    raise exception 'release_reading: unknown' using errcode = '22023';
  end if;
  perform public.release_fingerprint();
  good_for := public.release_kept_snapshot();
  select r.answer into found_answer
    from public.release_readings r
   where r.reading = asked and r.code_key = code and r.snap::text = good_for::text;
  if found_answer is null then
    found_answer := case asked
      when 'summary' then public.release_summary()
      when 'plates' then public.release_plate_changes()
      else public.release_check_inputs() end;
    if good_for is not null and current_setting('transaction_read_only') = 'off'
       and current_setting('transaction_isolation') = 'read committed' then
      insert into public.release_readings as k (reading, snap, code_key, answer)
      values (asked, good_for, code, found_answer)
      on conflict (reading) do update
         set snap = excluded.snap, code_key = excluded.code_key, answer = excluded.answer;
    end if;
  end if;
  if asked <> 'summary' then
    return found_answer;
  end if;
  return found_answer || jsonb_build_object('marks', coalesce(
    (select jsonb_agg(jsonb_build_object('mark', m.mark, 'checkedBy', m.checked_by, 'checkedAt', m.checked_at)
                      order by m.mark)
       from public.release_marks m where m.fingerprint = found_answer ->> 'fingerprint'), '[]'::jsonb));
end;
$function$;

revoke all on public.release_readings from public;
revoke all on function public.release_kept_snapshot() from public;
revoke all on function public.release_code_key() from public;
revoke all on function public.release_reading(text) from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'service_role') then
    revoke all on public.release_readings from service_role;
    revoke all on function public.release_kept_snapshot() from service_role;
    revoke all on function public.release_code_key() from service_role;
    grant execute on function public.release_reading(text) to service_role;
  end if;
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.release_readings from anon, authenticated;
    revoke all on function public.release_kept_snapshot() from anon, authenticated;
    revoke all on function public.release_code_key() from anon, authenticated;
    revoke all on function public.release_reading(text) from anon, authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';

-- (the draft keeps its shape and its content)
set local statement_timeout = '15min';
select public.rebuild_draft();
