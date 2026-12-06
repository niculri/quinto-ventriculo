-- release_fingerprint() keeps the fingerprint it computed, and computes it again only when public or the draft were
-- written since.
--
-- The fingerprint reads every table that publishing compares, in public and in the draft. It costs about half a second
-- on a quiet database and several seconds while the database is busy (after an import), and release_summary() and
-- set_release_mark() ask for it on each call. Now:
--
--   * Every one of those tables, in both schemas, has a trigger per statement, enabled «always» (also under
--     session_replication_role = replica), that writes the transaction's id into public.release_writes (one row per
--     transaction: two importers in parallel never wait for each other). What writes with its triggers off
--     (reset_draft()) or forgets the fingerprint kept (rebuild_draft()) writes its id there itself.
--   * public.release_fingerprint_cache holds the last fingerprint and the snapshot it was read with, in one statement.
--     It counts while no transaction that the snapshot did not see has committed a row of release_writes. A
--     transaction that writes after it, commits or not, is in release_writes with an id the snapshot did not see; one
--     that is still running is seen by nobody else, as if the fingerprint were computed again; one rolled back takes
--     its row with it.
--   * The fingerprint is kept only by a transaction in read committed that has not written anything yet (no id), so a
--     write of its own after it always has an id the snapshot did not see; only if the newest snapshot wins, and only
--     if no other transaction is keeping one (nobody waits for another to finish). It counts only for sessions with
--     the same settings that change how a row reads as text (DateStyle, IntervalStyle, TimeZone, extra_float_digits).
--   * A kept snapshot from after the current one (a copy restored from a dump) is thrown away.
--   * rebuild_draft(), with which every migration ends, puts the trigger on every table (the new ones too) and forgets
--     the fingerprint; draft_drift() says which table has no trigger, and while one has none nothing is kept.
--   * The fingerprint is the same as before (the marks already made still count). publish_release() and
--     revert_release() still compute everything from scratch: if the kept one were ever wrong, publishing would refuse
--     («the draft changed»), never publish what was not reviewed.

-- ─────────────────────────────────────────────── release_writes ─────────────────────────────────────────────

-- The transactions that wrote a table publishing compares, since the fingerprint kept.
create table public.release_writes (
  xid pg_catalog.xid8 primary key
);
comment on table public.release_writes is
  'Transactions that wrote a table the release fingerprint reads. Only release_fingerprint() deletes from it: deleting '
  'by hand can make it give back an old fingerprint.';
alter table public.release_writes enable row level security;

-- The last fingerprint, the snapshot it was read with and what of the tables it read (release_digest_key()).
create table public.release_fingerprint_cache (
  only_row boolean primary key default true check (only_row),
  snap pg_catalog.pg_snapshot not null,
  digest_key text not null,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{32}$')
);
alter table public.release_fingerprint_cache enable row level security;
comment on table public.release_fingerprint_cache is
  'The release fingerprint kept. To forget it, also insert the id of the same transaction into release_writes '
  '(as rebuild_draft() does): without it a slower call can keep an old one.';

insert into public.draft_exclusions (kind, name, reason) values
  ('table', 'release_writes', 'Review tool: which transactions wrote since the fingerprint kept.'),
  ('table', 'release_fingerprint_cache', 'Review tool: the fingerprint kept.'),
  ('function', 'release_note_write', 'Review tool: writes release_writes.'),
  ('function', 'release_watch_gaps', 'Review tool: reads the draft.'),
  ('function', 'release_watch', 'Review tool: puts a trigger on the draft.'),
  ('function', 'release_digest_key', 'Review tool: reads the draft.');

-- ───────────────────────────────────────────────── functions ────────────────────────────────────────────────

create function public.release_note_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.release_writes (xid) values (pg_catalog.pg_current_xact_id()) on conflict do nothing;
  return null;
end;
$$;

-- The tables the fingerprint reads, in public or in the draft, without their release_note_write trigger as
-- release_watch() makes it.
create function public.release_watch_gaps()
returns table (sch text, tbl text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.sch, m.name
    from public.draft_mirror() m
   cross join (values ('public'), ('draft')) as s (sch)
   where m.kind = 'table' and m.name <> 'anki_card_changes'
     and not exists (
       select from pg_catalog.pg_trigger t
         join pg_catalog.pg_class c on c.oid = t.tgrelid
         join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = s.sch and c.relname = m.name and t.tgname = 'release_note_write'
          and t.tgfoid = 'public.release_note_write()'::pg_catalog.regprocedure and t.tgenabled = 'A'
          -- after (not before nor instead of), for each statement, on insert, delete, update and truncate, on every
          -- column and without a condition
          and t.tgtype::integer & 127 = 60 and t.tgattr = ''::pg_catalog.int2vector and t.tgqual is null)
   order by 1, 2;
$$;

create function public.release_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select g.sch, g.tbl from public.release_watch_gaps() g loop
    execute format('drop trigger if exists release_note_write on %I.%I', r.sch, r.tbl);
    execute format('create trigger release_note_write after insert or update or delete or truncate on %I.%I '
                   'for each statement execute function public.release_note_write()', r.sch, r.tbl);
    execute format('alter table %I.%I enable always trigger release_note_write', r.sch, r.tbl);
  end loop;
end;
$$;

-- What the fingerprint reads (each table and its columns with their types, and the settings that change how a row
-- reads as text) and each release_note_write trigger as it is now, or null while a table has none. Turning a trigger
-- off and on again, or making it again, changes its row of pg_trigger (its xmin): what was written meanwhile without it
-- is not lost.
create function public.release_digest_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select from public.release_watch_gaps()) then null
              else md5(concat_ws('|', current_setting('DateStyle'), current_setting('IntervalStyle'),
                                 current_setting('TimeZone'), current_setting('extra_float_digits'),
                                 (select string_agg(m.name || ':' || array_to_string(array(
                                           select a.attname || ' ' || pg_catalog.format_type(a.atttypid, a.atttypmod)
                                             from pg_catalog.pg_attribute a
                                            where a.attrelid = m.oid
                                              and a.attname = any (public.release_digest_columns(m.name))
                                            order by a.attnum), ','), ';' order by m.name)
                                    from public.draft_mirror() m
                                   where m.kind = 'table' and m.name <> 'anki_card_changes'),
                                 (select string_agg(t.oid::text || '/' || t.xmin::text, ',' order by t.oid)
                                    from pg_catalog.pg_trigger t
                                   where t.tgname = 'release_note_write'
                                     and t.tgfoid = 'public.release_note_write()'::pg_catalog.regprocedure))) end;
$$;

create or replace function public.release_fingerprint()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  key text;
  writable boolean := current_setting('transaction_read_only') = 'off';
  fp text;
  sane boolean;
  valid boolean;
  snap pg_catalog.pg_snapshot;
  keep boolean;
begin
  -- (the key in the same statement as the lookup: both see the same triggers and the same writes)
  select k.key, c.fingerprint,
         pg_catalog.pg_snapshot_xmax(c.snap) <= pg_catalog.pg_snapshot_xmax(pg_catalog.pg_current_snapshot()),
         c.digest_key = k.key and not exists (select from public.release_writes w
                                               where not pg_catalog.pg_visible_in_snapshot(w.xid, c.snap))
    into key, fp, sane, valid
    from (select public.release_digest_key() as key) k
    left join public.release_fingerprint_cache c on true;
  if sane and valid then
    return fp;
  end if;
  -- A row kept with a snapshot from after this one did not come from this database (a copy restored from a dump): it
  -- goes, and the id of this transaction says so to any snapshot older than it.
  if not sane and writable then
    delete from public.release_fingerprint_cache where true;
    insert into public.release_writes (xid) values (pg_catalog.pg_current_xact_id()) on conflict do nothing;
  end if;
  keep := key is not null and writable and pg_catalog.pg_current_xact_id_if_assigned() is null
          and current_setting('transaction_isolation') = 'read committed';
  select pg_catalog.pg_current_snapshot(),
         public.release_digests_fingerprint(public.release_digests('public'), public.release_digests('draft'))
    into snap, fp;
  if keep and pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('public.release_fingerprint_cache')) then
    insert into public.release_fingerprint_cache as c (snap, digest_key, fingerprint)
    values (snap, key, fp)
    on conflict (only_row) do update
       set snap = excluded.snap, digest_key = excluded.digest_key, fingerprint = excluded.fingerprint
     where pg_catalog.pg_snapshot_xmin(c.snap) <= pg_catalog.pg_snapshot_xmin(excluded.snap);
    -- What finished before the snapshot kept is in it (and what comes later keeps the snapshot or a newer one).
    delete from public.release_writes w
     where w.xid < (select pg_catalog.pg_snapshot_xmin(c.snap) from public.release_fingerprint_cache c);
  end if;
  return fp;
end;
$$;

select public.release_watch();

CREATE OR REPLACE FUNCTION public.reset_draft()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '55s'
AS $function$
declare
  tables text[];
  done text[] := '{}';
  next_one text;
  cols text;
  keys text;
  t text;
  counts jsonb := '{}'::jsonb;
  n bigint;
  r record;
begin
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    raise exception 'reset_draft: there is no draft schema (run public.rebuild_draft())';
  end if;
  select array_agg(m.name order by m.name) into tables from public.draft_mirror() m where m.kind = 'table';
  if tables is null then
    return counts;
  end if;

  execute 'lock table ' || (select string_agg(format('public.%I', x), ', ') from unnest(tables) x)
          || ' in share mode';
  execute 'truncate table ' || (select string_agg(format('draft.%I', x), ', ') from unnest(tables) x);
  -- (the copy below runs with the triggers off: release_fingerprint() learns of it here)
  insert into public.release_writes (xid) values (pg_catalog.pg_current_xact_id()) on conflict do nothing;

  -- Parents before children (a table that points to itself is filled in one statement: its keys are checked at
  -- the end of it).
  while cardinality(done) < cardinality(tables) loop
    select x into next_one
      from unnest(tables) x
     where not (x = any (done))
       and not exists (
         select from pg_catalog.pg_constraint c
           join pg_catalog.pg_class f on f.oid = c.confrelid
          where c.contype = 'f' and c.conrelid = format('public.%I', x)::regclass
            and f.relnamespace = 'public'::regnamespace and f.relname <> x
            and not (f.relname::text = any (done)))
     order by x
     limit 1;
    if next_one is null then
      raise exception 'reset_draft: the foreign keys of public go in a circle';
    end if;
    t := next_one;
    select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols
      from pg_catalog.pg_attribute a
     where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped
       and a.attgenerated = '';
    select string_agg(format('%I', a.attname), ', ' order by k.i) into keys
      from pg_catalog.pg_index i
      cross join lateral unnest(i.indkey) with ordinality as k (attnum, i)
      join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
     where i.indrelid = format('public.%I', t)::regclass and i.indisprimary;
    execute format('alter table draft.%I disable trigger user', t);
    execute format('insert into draft.%1$I (%2$s) %3$s select %2$s from public.%1$I %4$s',
                   t, cols,
                   case when exists (select from pg_catalog.pg_attribute a
                                      where a.attrelid = format('public.%I', t)::regclass
                                        and a.attidentity <> '' and not a.attisdropped)
                        then 'overriding system value' else '' end,
                   case when keys is null then '' else 'order by ' || keys end);
    get diagnostics n = row_count;
    execute format('alter table draft.%I enable trigger user', t);
    counts := counts || jsonb_build_object(t, n);
    done := done || t;
  end loop;

  -- The triggers that public has off stay off.
  for r in select m.name as tbl, g.tgname
             from public.draft_mirror() m
             join pg_catalog.pg_trigger g on g.tgrelid = m.oid and not g.tgisinternal and g.tgenabled = 'D'
            where m.kind = 'table' loop
    if exists (select from pg_catalog.pg_trigger d where d.tgrelid = format('draft.%I', r.tbl)::regclass
                  and d.tgname = r.tgname) then
      execute format('alter table draft.%I disable trigger %I', r.tbl, r.tgname);
    end if;
  end loop;

  -- «enable trigger user» left release_note_write firing only on origin: back to always.
  perform public.release_watch();

  for r in select m.name from public.draft_mirror() m where m.kind = 'sequence' loop
    execute format('select pg_catalog.setval(%L, s.last_value, s.is_called) from public.%I s',
                   format('draft.%I', r.name), r.name);
  end loop;
  -- And the identity sequences (each table has its own, made by LIKE … INCLUDING IDENTITY): the rows came with their
  -- values, so the next one has to start after them, as in public.
  for r in select m.name as tbl, a.attname
             from public.draft_mirror() m
             join pg_catalog.pg_attribute a on a.attrelid = m.oid and a.attnum > 0 and not a.attisdropped
            where m.kind = 'table' and a.attidentity <> '' loop
    execute format('select pg_catalog.setval(%L, s.last_value, s.is_called) from %s s',
                   pg_catalog.pg_get_serial_sequence(format('draft.%I', r.tbl), r.attname),
                   pg_catalog.pg_get_serial_sequence(format('public.%I', r.tbl), r.attname));
  end loop;
  return counts;
end;
$function$;

CREATE OR REPLACE FUNCTION public.rebuild_draft()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET check_function_bodies TO 'off'
 SET search_path TO ''
AS $function$
declare
  pattern text := public.draft_pattern('public');
  r record;
  def text;
  privilege text;
  has_service boolean := exists (select from pg_catalog.pg_roles where rolname = 'service_role');
  has_anon boolean := exists (select from pg_catalog.pg_roles where rolname = 'anon');
  draft_ns oid;
  result jsonb;
begin
  -- Step 1.7, part 3: a draft with changes that are not published stops it.
  if coalesce(current_setting('qv.discard_draft', true), '') <> 'on' then
    select string_agg(format('%s (%s)', x.tbl, x.rows), ', ' order by x.tbl) into def
      from public.draft_pending_changes() x;
    if def is not null then
      raise exception 'rebuild_draft: the draft has changes that are not published (%): publish them, or discard them with reset_draft(), before migrating; a migration that means to lose them says so first with «set local qv.discard_draft = ''on''»',
        def;
    end if;
  end if;

  -- Policies are not copied (this database has none: only the API reads it, with the service key).
  if exists (select from pg_catalog.pg_policy p
               join public.draft_mirror() m on m.kind = 'table' and m.oid = p.polrelid) then
    raise exception 'rebuild_draft: a table of public has policies, and the draft does not copy them';
  end if;

  -- «drop schema … cascade» would also drop, without a word, whatever outside the draft depends on it (a view of
  -- public over a draft table, a function with a SQL-standard body that reads it, a foreign key, a trigger, a
  -- default): nothing outside the draft may.
  draft_ns := (select n.oid from pg_catalog.pg_namespace n where n.nspname = 'draft');
  select string_agg(distinct x.what, '; ' order by x.what) into def from (
    select pg_catalog.pg_describe_object(d.classid, d.objid, d.objsubid) as what
      from pg_catalog.pg_depend d
     where d.deptype in ('n', 'a')
       and case d.refclassid
             when 'pg_catalog.pg_class'::regclass then
               (select o.relnamespace from pg_catalog.pg_class o where o.oid = d.refobjid)
             when 'pg_catalog.pg_proc'::regclass then
               (select o.pronamespace from pg_catalog.pg_proc o where o.oid = d.refobjid)
             when 'pg_catalog.pg_type'::regclass then
               (select o.typnamespace from pg_catalog.pg_type o where o.oid = d.refobjid)
           end = draft_ns
       -- (an object of a kind not listed here counts as outside: better to stop than to lose it)
       and coalesce(case d.classid
             when 'pg_catalog.pg_class'::regclass then
               (select o.relnamespace from pg_catalog.pg_class o where o.oid = d.objid)
             when 'pg_catalog.pg_proc'::regclass then
               (select o.pronamespace from pg_catalog.pg_proc o where o.oid = d.objid)
             when 'pg_catalog.pg_type'::regclass then
               (select o.typnamespace from pg_catalog.pg_type o where o.oid = d.objid)
             when 'pg_catalog.pg_constraint'::regclass then
               (select o.connamespace from pg_catalog.pg_constraint o where o.oid = d.objid)
             when 'pg_catalog.pg_trigger'::regclass then
               (select c.relnamespace from pg_catalog.pg_trigger o
                  join pg_catalog.pg_class c on c.oid = o.tgrelid where o.oid = d.objid)
             when 'pg_catalog.pg_attrdef'::regclass then
               (select c.relnamespace from pg_catalog.pg_attrdef o
                  join pg_catalog.pg_class c on c.oid = o.adrelid where o.oid = d.objid)
             when 'pg_catalog.pg_rewrite'::regclass then
               (select c.relnamespace from pg_catalog.pg_rewrite o
                  join pg_catalog.pg_class c on c.oid = o.ev_class where o.oid = d.objid)
             when 'pg_catalog.pg_policy'::regclass then
               (select c.relnamespace from pg_catalog.pg_policy o
                  join pg_catalog.pg_class c on c.oid = o.polrelid where o.oid = d.objid)
           end, 0) <> draft_ns
  ) x
   where draft_ns is not null;
  if def is not null then
    raise exception 'rebuild_draft: these objects outside the draft depend on it and would be dropped with it: %',
      def;
  end if;

  drop schema if exists draft cascade;
  create schema draft;
  revoke all on schema draft from public;
  if has_anon then
    execute 'revoke all on schema draft from anon, authenticated';
  end if;
  if has_service then
    execute 'grant usage on schema draft to service_role';
  end if;

  -- Sequences first: the defaults of the tables use them.
  for r in select m.name, s.* from public.draft_mirror() m join pg_catalog.pg_sequence s on s.seqrelid = m.oid
            where m.kind = 'sequence' order by m.name loop
    execute format(
      'create sequence draft.%I as %s increment by %s minvalue %s maxvalue %s start with %s cache %s %s',
      r.name, pg_catalog.format_type(r.seqtypid, null), r.seqincrement, r.seqmin, r.seqmax, r.seqstart,
      r.seqcache, case when r.seqcycle then 'cycle' else 'no cycle' end);
  end loop;

  -- Tables: columns (with NOT NULL, generated columns and identities), then their defaults.
  for r in select m.name from public.draft_mirror() m where m.kind = 'table' order by m.name loop
    execute format(
      'create table draft.%1$I (like public.%1$I including generated including identity including storage)',
      r.name);
  end loop;
  for r in select m.name as tbl, a.attname, pg_catalog.pg_get_expr(d.adbin, d.adrelid) as expr
             from public.draft_mirror() m
             join pg_catalog.pg_attribute a on a.attrelid = m.oid and a.attnum > 0 and not a.attisdropped
             join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
            where m.kind = 'table' and a.attgenerated = '' and a.attidentity = '' loop
    execute format('alter table draft.%I alter column %I set default %s',
                   r.tbl, r.attname, regexp_replace(r.expr, pattern, 'draft.\1', 'g'));
  end loop;
  -- Serial sequences belong to their column, as in public.
  for r in select m.name as seq, t.relname as tbl, a.attname
             from public.draft_mirror() m
             join pg_catalog.pg_depend d on d.classid = 'pg_class'::regclass and d.objid = m.oid and d.deptype = 'a'
             join pg_catalog.pg_class t on t.oid = d.refobjid
             join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
            where m.kind = 'sequence' loop
    execute format('alter sequence draft.%I owned by draft.%I.%I', r.seq, r.tbl, r.attname);
  end loop;

  -- Constraints (the NOT NULL ones came with the columns), indexes, and then the foreign keys.
  for r in select m.name as tbl, c.conname, pg_catalog.pg_get_constraintdef(c.oid) as def
             from public.draft_mirror() m
             join pg_catalog.pg_constraint c on c.conrelid = m.oid
            where m.kind = 'table' and c.contype in ('p', 'u', 'c', 'x')
            order by m.name, case c.contype when 'p' then 0 when 'u' then 1 else 2 end, c.conname loop
    execute format('alter table draft.%I add constraint %I %s',
                   r.tbl, r.conname, regexp_replace(r.def, pattern, 'draft.\1', 'g'));
  end loop;
  for r in select pg_catalog.pg_get_indexdef(i.indexrelid) as def
             from public.draft_mirror() m
             join pg_catalog.pg_index i on i.indrelid = m.oid
            where m.kind = 'table'
              and not exists (select from pg_catalog.pg_constraint c where c.conindid = i.indexrelid
                                 and c.conrelid = m.oid and c.contype in ('p', 'u', 'x'))
            order by 1 loop
    execute regexp_replace(r.def, pattern, 'draft.\1', 'g');
  end loop;
  for r in select m.name as tbl, c.conname, pg_catalog.pg_get_constraintdef(c.oid) as def
             from public.draft_mirror() m
             join pg_catalog.pg_constraint c on c.conrelid = m.oid
            where m.kind = 'table' and c.contype = 'f'
            order by m.name, c.conname loop
    if regexp_replace(r.def, pattern, '', 'g') ~ '\mREFERENCES\s+public\.' then
      raise exception 'rebuild_draft: %.% points to a table that the draft does not copy', r.tbl, r.conname;
    end if;
    execute format('alter table draft.%I add constraint %I %s',
                   r.tbl, r.conname, regexp_replace(r.def, pattern, 'draft.\1', 'g'));
  end loop;

  -- Row level security as in public (on, with no policies), and the same privileges for service_role.
  for r in select m.name, c.relrowsecurity, c.relforcerowsecurity, m.oid
             from public.draft_mirror() m join pg_catalog.pg_class c on c.oid = m.oid
            where m.kind = 'table' loop
    if r.relrowsecurity then
      execute format('alter table draft.%I enable row level security', r.name);
    end if;
    if r.relforcerowsecurity then
      execute format('alter table draft.%I force row level security', r.name);
    end if;
    execute format('revoke all on draft.%I from public', r.name);
    if has_anon then
      execute format('revoke all on draft.%I from anon, authenticated', r.name);
    end if;
    if has_service then
      foreach privilege in array array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']
      loop
        if pg_catalog.has_table_privilege('service_role', r.oid, privilege) then
          execute format('grant %s on draft.%I to service_role', privilege, r.name);
        end if;
      end loop;
    end if;
  end loop;
  for r in select m.name, m.oid from public.draft_mirror() m where m.kind = 'sequence' loop
    execute format('revoke all on sequence draft.%I from public', r.name);
    if has_anon then
      execute format('revoke all on sequence draft.%I from anon, authenticated', r.name);
    end if;
    if has_service then
      foreach privilege in array array['usage', 'select', 'update'] loop
        if pg_catalog.has_sequence_privilege('service_role', r.oid, privilege) then
          execute format('grant %s on sequence draft.%I to service_role', privilege, r.name);
        end if;
      end loop;
    end if;
  end loop;

  -- Functions, with the same privileges for service_role and none for anybody else.
  for r in select m.oid, pg_catalog.pg_get_functiondef(m.oid) as def,
                  pg_catalog.pg_get_function_identity_arguments(m.oid) as args, m.name
             from public.draft_mirror() m where m.kind = 'function' order by m.name, m.oid loop
    execute regexp_replace(r.def, pattern, 'draft.\1', 'g');
    def := format('draft.%I(%s)', r.name, r.args);
    execute format('revoke all on function %s from public', def);
    if has_anon then
      execute format('revoke all on function %s from anon, authenticated', def);
    end if;
    if has_service and pg_catalog.has_function_privilege('service_role', r.oid, 'execute') then
      execute format('grant execute on function %s to service_role', def);
    end if;
  end loop;

  -- Triggers of the copied tables whose function is copied too, as enabled as in public.
  for r in select m.name as tbl, t.tgname, t.tgenabled, pg_catalog.pg_get_triggerdef(t.oid) as def
             from public.draft_mirror() m
             join pg_catalog.pg_trigger t on t.tgrelid = m.oid and not t.tgisinternal
            where m.kind = 'table'
              and exists (select from public.draft_mirror() f where f.kind = 'function' and f.oid = t.tgfoid)
            order by m.name, t.tgname loop
    execute regexp_replace(r.def, pattern, 'draft.\1', 'g');
    if r.tgenabled = 'D' then
      execute format('alter table draft.%I disable trigger %I', r.tbl, r.tgname);
    end if;
  end loop;

  -- Every table of the draft is new: it gets the trigger that tells release_fingerprint() it was written, and the
  -- fingerprint kept is forgotten (a migration may change what it reads without writing a row).
  perform public.release_watch();
  delete from public.release_fingerprint_cache where true;
  insert into public.release_writes (xid) values (pg_catalog.pg_current_xact_id()) on conflict do nothing;
  result := public.reset_draft();
  -- Revisión de cero (1.7, parte 3): every table the draft copies is one that publishing takes (it has a primary key,
  -- its columns can be compared, and the foreign keys do not go in a circle). A migration that adds one that is not
  -- stops here, in its own test, instead of the owner's next publication (or undoing).
  perform from public.release_tables();
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.draft_drift()
 RETURNS TABLE(object text, name text, problem text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  p_public text := public.draft_pattern('public');
  p_draft text := public.draft_pattern('draft');
begin
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    return query select 'schema'::text, 'draft'::text, 'missing'::text;
    return;
  end if;
  return query
  with objects as (
    -- schema, oid, kind, name of every object to compare: public's copied ones and everything in draft.
    select 'public' as sch, m.oid, m.kind, m.name from public.draft_mirror() m
    union all
    select 'draft', c.oid, case when c.relkind = 'S' then 'sequence' else 'table' end, c.relname::text
      from pg_catalog.pg_class c
     where c.relnamespace = 'draft'::regnamespace and c.relkind in ('r', 'p', 'S')
       and not exists (select from pg_catalog.pg_depend d where d.classid = 'pg_class'::regclass
                          and d.objid = c.oid and d.deptype = 'i')
    union all
    select 'draft', p.oid, 'function', p.proname::text
      from pg_catalog.pg_proc p where p.pronamespace = 'draft'::regnamespace
  ),
  items as (
    -- (schema, object, name, value), the value already normalized.
    select o.sch, 'table' as object, o.name,
           format('rls=%s force=%s policies=%s', c.relrowsecurity, c.relforcerowsecurity,
                  (select count(*) from pg_catalog.pg_policy p where p.polrelid = c.oid)) as value
      from objects o join pg_catalog.pg_class c on c.oid = o.oid where o.kind = 'table'
    union all
    select o.sch, 'column', o.name || '.' || a.attname,
           format('#%s %s notnull=%s collation=%s identity=%s generated=%s default=%s',
                  row_number() over (partition by o.sch, o.name order by a.attnum),
                  pg_catalog.format_type(a.atttypid, a.atttypmod), a.attnotnull,
                  coalesce((select l.collname from pg_catalog.pg_collation l
                             where l.oid = a.attcollation and a.attcollation <> 100), '-'),
                  a.attidentity, a.attgenerated,
                  coalesce(regexp_replace(pg_catalog.pg_get_expr(d.adbin, d.adrelid),
                                          case o.sch when 'public' then p_public else p_draft end, '@.\1', 'g'),
                           '-'))
      from objects o
      join pg_catalog.pg_attribute a on a.attrelid = o.oid and a.attnum > 0 and not a.attisdropped
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where o.kind = 'table'
    union all
    select o.sch, 'constraint', o.name || '.' || c.conname,
           c.contype::text || ' ' || regexp_replace(pg_catalog.pg_get_constraintdef(c.oid),
                                              case o.sch when 'public' then p_public else p_draft end, '@.\1', 'g')
             || case when c.condeferrable then ' deferrable' else '' end
             || case when c.condeferred then ' deferred' else '' end
      from objects o join pg_catalog.pg_constraint c on c.conrelid = o.oid where o.kind = 'table'
    union all
    select o.sch, 'index', o.name || '.' || x.relname,
           regexp_replace(pg_catalog.pg_get_indexdef(i.indexrelid),
                          case o.sch when 'public' then p_public else p_draft end, '@.\1', 'g')
      from objects o
      join pg_catalog.pg_index i on i.indrelid = o.oid
      join pg_catalog.pg_class x on x.oid = i.indexrelid
     where o.kind = 'table'
    union all
    select o.sch, 'sequence', o.name,
           format('%s increment=%s min=%s max=%s start=%s cache=%s cycle=%s owned=%s',
                  pg_catalog.format_type(s.seqtypid, null), s.seqincrement, s.seqmin, s.seqmax, s.seqstart,
                  s.seqcache, s.seqcycle,
                  coalesce((select t.relname || '.' || a.attname
                              from pg_catalog.pg_depend d
                              join pg_catalog.pg_class t on t.oid = d.refobjid
                              join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
                             where d.classid = 'pg_class'::regclass and d.objid = o.oid and d.deptype = 'a'), '-'))
      from objects o join pg_catalog.pg_sequence s on s.seqrelid = o.oid where o.kind = 'sequence'
    union all
    select o.sch, 'function', o.name || '(' || pg_catalog.pg_get_function_identity_arguments(o.oid) || ')',
           regexp_replace(pg_catalog.pg_get_functiondef(o.oid),
                          case o.sch when 'public' then p_public else p_draft end, '@.\1', 'g')
      from objects o where o.kind = 'function'
    union all
    select o.sch, 'trigger', o.name || '.' || t.tgname,
           regexp_replace(pg_catalog.pg_get_triggerdef(t.oid),
                          case o.sch when 'public' then p_public else p_draft end, '@.\1', 'g')
             || ' enabled=' || t.tgenabled::text
      from objects o join pg_catalog.pg_trigger t on t.tgrelid = o.oid and not t.tgisinternal
     where o.kind = 'table'
       -- (release_watch() puts its own trigger on both sides, outside what rebuild_draft() copies)
       and t.tgfoid <> 'public.release_note_write()'::pg_catalog.regprocedure
       -- In public, only the triggers whose function the draft copies.
       and (o.sch = 'draft'
            or exists (select from public.draft_mirror() f where f.kind = 'function' and f.oid = t.tgfoid))
    union all
    select o.sch, 'privilege', 'service_role on table ' || o.name,
           (select coalesce(string_agg(x, ',' order by x), '-')
              from unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) x
             where pg_catalog.has_table_privilege('service_role', c.oid, x))
      from objects o join pg_catalog.pg_class c on c.oid = o.oid and c.relkind in ('r', 'p')
     where o.kind = 'table' and exists (select from pg_catalog.pg_roles where rolname = 'service_role')
    union all
    select o.sch, 'privilege', 'service_role on sequence ' || o.name,
           (select coalesce(string_agg(x, ',' order by x), '-')
              from unnest(array['usage', 'select', 'update']) x
             where pg_catalog.has_sequence_privilege('service_role', c.oid, x))
      from objects o join pg_catalog.pg_class c on c.oid = o.oid and c.relkind = 'S'
     where o.kind = 'sequence' and exists (select from pg_catalog.pg_roles where rolname = 'service_role')
    union all
    select o.sch, 'privilege',
           'service_role on function ' || o.name || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
           pg_catalog.has_function_privilege('service_role', p.oid, 'execute')::text
      from objects o join pg_catalog.pg_proc p on p.oid = o.oid
     where o.kind = 'function' and exists (select from pg_catalog.pg_roles where rolname = 'service_role')
  ),
  pub as (select * from items where sch = 'public'),
  dra as (select * from items where sch = 'draft')
  select coalesce(p.object, d.object), coalesce(p.name, d.name),
         case when d.name is null then 'missing in draft'
              when p.name is null then 'only in draft'
              else 'differs: public «' || p.value || '» draft «' || d.value || '»' end
    from pub p full join dra d on d.object = p.object and d.name = p.name
   where p.value is distinct from d.value
  union all
  -- A tool of the draft (or a function that reads it) that rebuild_draft() would copy.
  select 'guard', i.name, 'mentions draft.* but is not in draft_exclusions'
    from pub i where i.object = 'function' and i.value ~* '\mdraft\M"?\s*\.'
  union all
  -- A copy that still reads or writes public (the text search configuration public.es is the only object shared).
  -- Any word «public» counts, in capitals, quoted, with spaces before the dot or in a string (format('%I.%I',
  -- 'public', …)): rebuild_draft() only rewrites `public.<object>` as pg_get_*def writes it.
  select 'guard', i.object || ' ' || i.name,
         'points to public: ' || substring(regexp_replace(i.value, '\mpublic\.es\M', '', 'g')
                                           from '(?i)("?\mpublic\M"?(?:\s*\.\s*"?[a-z0-9_]+)?)')
    from dra i where regexp_replace(i.value, '\mpublic\.es\M', '', 'g') ~* '\mpublic\M'
  union all
  -- A copy without `set search_path = ''` would find by its search path (public, or the caller's) the names it does
  -- not qualify.
  select 'guard', 'function ' || o.name || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
         'has no «set search_path = ''''»: its copy would find in public what it names without a schema'
    from objects o join pg_catalog.pg_proc p on p.oid = o.oid
   where o.sch = 'draft' and o.kind = 'function'
     and not coalesce(p.proconfig, '{}') @> array['search_path=""']
  union all
  -- What of public the draft does not know how to copy (views, materialized views, foreign tables, aggregates): it
  -- has to be copied by rebuild_draft() or named in draft_exclusions.
  select 'guard', case c.relkind when 'v' then 'view ' when 'm' then 'materialized view ' else 'foreign table ' end
                  || c.relname,
         'the draft does not copy it: copy it in rebuild_draft() or add it to draft_exclusions'
    from pg_catalog.pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm', 'f')
     and not exists (select from public.draft_exclusions e where e.kind = 'table' and e.name = c.relname)
     and not exists (select from pg_catalog.pg_depend d
                      where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
  union all
  select 'guard', 'aggregate ' || p.proname,
         'the draft does not copy it: copy it in rebuild_draft() or add it to draft_exclusions'
    from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind in ('a', 'w')
     and not exists (select from public.draft_exclusions e where e.kind = 'function' and e.name = p.proname)
     and not exists (select from pg_catalog.pg_depend d
                      where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  union all
  select 'guard', r.rolname || ' on ' || x.what, 'anon and authenticated have no privilege on the draft'
    from pg_catalog.pg_roles r
    cross join lateral (
      select 'schema draft' as what where pg_catalog.has_schema_privilege(r.oid, 'draft', 'usage, create')
      union all
      select 'table ' || c.relname from pg_catalog.pg_class c
       where c.relnamespace = 'draft'::regnamespace and c.relkind in ('r', 'p')
         and pg_catalog.has_table_privilege(r.oid, c.oid,
               'select, insert, update, delete, truncate, references, trigger')
      union all
      select 'sequence ' || c.relname from pg_catalog.pg_class c
       where c.relnamespace = 'draft'::regnamespace and c.relkind = 'S'
         -- (in a CASE: the planner could check the privilege before the kind, on a relation that is no sequence)
         and case when c.relkind = 'S' then pg_catalog.has_sequence_privilege(r.oid, c.oid, 'usage, select, update')
                  else false end
      union all
      select 'function ' || p.proname from pg_catalog.pg_proc p
       where p.pronamespace = 'draft'::regnamespace and pg_catalog.has_function_privilege(r.oid, p.oid, 'execute')
    ) x
   where r.rolname in ('anon', 'authenticated')
  union all
  select 'guard', g.sch || '.' || g.tbl, 'release_fingerprint() would not know when it is written: run public.release_watch()'
    from public.release_watch_gaps() g
   order by 1, 2;
end;
$function$;

-- ───────────────────────────────────────────────── privileges ───────────────────────────────────────────────

revoke all on public.release_writes, public.release_fingerprint_cache from public;
revoke all on function public.release_note_write() from public;
revoke all on function public.release_watch_gaps() from public;
revoke all on function public.release_watch() from public;
revoke all on function public.release_digest_key() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'service_role') then
    revoke all on public.release_writes, public.release_fingerprint_cache from service_role;
    revoke all on function public.release_note_write() from service_role;
    revoke all on function public.release_watch_gaps() from service_role;
    revoke all on function public.release_watch() from service_role;
    revoke all on function public.release_digest_key() from service_role;
  end if;
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.release_writes, public.release_fingerprint_cache from anon, authenticated;
    revoke all on function public.release_note_write() from anon, authenticated;
    revoke all on function public.release_watch_gaps() from anon, authenticated;
    revoke all on function public.release_watch() from anon, authenticated;
    revoke all on function public.release_digest_key() from anon, authenticated;
  end if;
end $$;
notify pgrst, 'reload schema';

select public.rebuild_draft();
