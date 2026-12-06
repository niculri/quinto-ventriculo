-- Publishing (and undoing) in batches: «Atlas anatomía» is too big to write in one call of 55 s.
--
-- A publication is now a task of several calls:
--
--   * publish_release(p) (same arguments and checks as before) writes nothing the students read: it creates the
--     publication as `publishing` and public.release_tasks, the one task in course.
--   * publish_release_step(p) first writes the plan, a pass of keys at a time (release_review()): every row of the
--     atlas tables that changes (release_changes, with its «before», in the order publishing writes them: new and
--     changed rows parents first, rows that go children first). Then it writes the next release_batch_size() rows of
--     the plan, checks them against the draft and moves public's digests by them. As many calls as needed.
--   * publish_release_finish(p), when the plan is written, writes everything else in one transaction (as publish_release
--     did) and checks that public's digests are the draft's: `published`.
--   * publish_release_discard(p) takes back, a batch per call, what the steps wrote, and then deletes the publication
--     (the one before is the last again, and stays undoable: its «before» is only deleted by publish_release_finish).
--   * revert_release(p) undoes in one call a publication without atlas rows, as before. With them it starts a task:
--     revert_release_step(p) takes the atlas back a batch at a time (keeping each row it replaces in
--     release_changes.after), revert_release_finish(p) takes back the rest and checks `before_digests`, and
--     revert_release_discard(p) puts back, in batches, what the steps took.
--
-- While there is a task:
--
--   * nobody else writes a table of public or of the draft that publishing compares: release_note_write(), the
--     trigger every one of them has, refuses (`busy`) unless the transaction is one of the task's (qv.release_batch).
--     That stops imports to the draft, `npm run unpublish`, reset_draft() and a migration's rebuild_draft();
--     publish_release(), revert_release(), reset_draft() and set_release_mark() also say it themselves;
--   * the atlas is hidden: plate_books() gives no books, plate_detail() no plate and search_plates() nothing, and
--     plates_status() says why. No student sees half an atlas. (The content version, release_log(), does not change
--     until the end: what the students had cached stays good.)
--   * every call checks that nothing could have written behind its back: release_digest_key() (the triggers, the
--     columns, the settings rows are read with) and release_shape() as when the task started (`changed`: only
--     discarding is left). The finish checks, as publish_release did, that public's digests end as the draft's.
--
-- And a migration keeps a draft with changes that are not published (the atlas imported and not published yet), when
-- no table it copies changed its columns and the migration wrote no content: rebuild_draft() makes the draft again and
-- fills it with its own rows instead of public's (draft_cannot_keep() says why not, and then it stops as before).
--
-- Additive: the publications already made do not change, and the last one stays undoable (its shape and digests do
-- not change: release_changes, releases and release_tasks are not content).

-- ───────────────────────────────────────────────── the task ─────────────────────────────────────────────────

alter table public.releases drop constraint releases_status_check;
alter table public.releases
  add constraint releases_status_check check (status in ('publishing', 'published', 'reverted'));

-- What an undoing step took out of public, to put it back if the undoing is discarded.
alter table public.release_changes add column after jsonb;

-- A batch reads its rows by id: with the id out of the key, each one read every row of its table and kind of change.
drop index public.release_changes_release;
create index release_changes_release on public.release_changes (release_id, table_name, op, id);
create index release_changes_release_id on public.release_changes (release_id, id);

-- The publication or undoing half done (one at most). The atlas changes of the task are the rows of release_changes
-- of its publication, of the tables release_tables() marks `batched`, with ids from first_change to last_change; the
-- ones already written are, publishing, those up to cursor_id; undoing, those from cursor_id. While `review` is not
-- null a publication is still writing that plan, a pass at a time (release_review()). `tables` keeps, by table, what
-- the review has to read and has read, the rows of each kind of change and how many are written, so that no call
-- counts the plan.
create table public.release_tasks (
  release_id integer primary key references public.releases (id) on delete cascade,
  kind text not null check (kind in ('publish', 'revert')),
  undoing boolean not null default false,
  started_by text not null check (length(btrim(started_by)) between 1 and 320),
  started_at timestamptz not null default now(),
  draft_digests jsonb,
  digests jsonb not null,
  digest_key text not null,
  first_change bigint not null,
  last_change bigint not null,
  cursor_id bigint not null,
  total integer not null check (total >= 0),
  review jsonb,
  tables jsonb not null default '{}'::jsonb,
  check ((kind = 'publish') = (draft_digests is not null)),
  check (review is null or kind = 'publish')
);
create unique index release_tasks_one on public.release_tasks ((true));
alter table public.release_tasks enable row level security;

-- How many atlas rows a call writes (the review reads four times as many keys a call). Measured over 71,000 terms: the
-- worst batch of 2000 takes 0.3 s in PGlite, and the cloud ran about 20 to 35 times slower than PGlite, so it stays
-- well under 20 s of the 55 s a call has.
create function public.release_batch_size()
returns integer
language sql
immutable
set search_path = ''
as $$ select 2000 $$;

-- ───────────────────────────────────────────── the tables it publishes ─────────────────────────────────────────

-- As before, and whether a table goes in batches (the atlas).
drop function public.release_tables();
create function public.release_tables()
returns table (tbl text, ord integer, pk text[], cols text[], decided text[], batched boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tables text[];
  done text[] := '{}';
  next_one text;
  i integer := 0;
begin
  select array_agg(m.name order by m.name) into tables
    from public.draft_mirror() m where m.kind = 'table' and m.name <> 'anki_card_changes';
  if tables is null then
    return;
  end if;
  while cardinality(done) < cardinality(tables) loop
    select x into next_one
      from unnest(tables) x
     where not (x = any (done))
       and not exists (
         select from pg_catalog.pg_constraint c
           join pg_catalog.pg_class f on f.oid = c.confrelid
          where c.contype = 'f' and c.conrelid = format('public.%I', x)::regclass
            and f.relnamespace = 'public'::regnamespace and f.relname <> x
            and f.relname::text = any (tables) and not (f.relname::text = any (done)))
     order by x
     limit 1;
    if next_one is null then
      raise exception 'release_tables: the foreign keys of public go in a circle';
    end if;
    i := i + 1;
    tbl := next_one;
    ord := i;
    select array_agg(a.attname::text order by k.n) into pk
      from pg_catalog.pg_index x
      cross join lateral unnest(x.indkey) with ordinality as k (attnum, n)
      join pg_catalog.pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.attnum
     where x.indrelid = format('public.%I', next_one)::regclass and x.indisprimary;
    if pk is null then
      raise exception 'release_tables: public.% has no primary key, and publishing goes by it', next_one;
    end if;
    select array_agg(a.attname::text order by a.attnum) into cols
      from pg_catalog.pg_attribute a
     where a.attrelid = format('public.%I', next_one)::regclass and a.attnum > 0 and not a.attisdropped
       and a.attgenerated = '';
    -- Revisión de cero (1.7, parte 3): the columns are compared as publishing compares them (`row(…) is distinct
    -- from row(…)`); a type without equality (json, xml, point) stops here, at the migration that brings it.
    execute format('select from public.%1$I p where row(%2$s) is distinct from row(%2$s) limit 0', next_one,
                   (select string_agg(format('p.%I', c), ', ') from unnest(cols) c));
    decided := case next_one
                 when 'notes' then array['version', 'published_at', 'version_at']
                 when 'quiz_questions' then array['version', 'answer_version']
                 else '{}'::text[] end;
    batched := next_one in ('plate_books', 'plates', 'plate_terms', 'plate_vocabulary', 'plate_words',
                            'plate_spellings');
    if batched and cardinality(decided) > 0 then
      raise exception 'release_tables: public.% decides columns, and a table in batches cannot', next_one;
    end if;
    return next;
    done := done || next_one;
  end loop;
  -- (the atlas is written before the rest, in other calls: no key may go between the two groups)
  select string_agg(format('%s → %s', c.conrelid::regclass, c.confrelid::regclass), ', ') into next_one
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class a on a.oid = c.conrelid and a.relnamespace = 'public'::regnamespace
    join pg_catalog.pg_class b on b.oid = c.confrelid and b.relnamespace = 'public'::regnamespace
   where c.contype = 'f' and a.relname::text = any (tables) and b.relname::text = any (tables)
     and (a.relname::text in ('plate_books', 'plates', 'plate_terms', 'plate_vocabulary', 'plate_words',
                              'plate_spellings'))
         <> (b.relname::text in ('plate_books', 'plates', 'plate_terms', 'plate_vocabulary', 'plate_words',
                                 'plate_spellings'));
  if next_one is not null then
    raise exception 'release_tables: a foreign key goes between the atlas and the rest: %', next_one;
  end if;
end;
$$;

-- ───────────────────────────────────────────── nobody else writes ───────────────────────────────────────────

create or replace function public.release_note_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('qv.release_batch', true) is distinct from 'on' and exists (select from public.release_tasks) then
    raise exception 'release_note_write: busy' using errcode = 'P0422',
      detail = 'a publication or its undoing is half done: continue it or discard it in the panel';
  end if;
  insert into public.release_writes (xid) values (pg_catalog.pg_current_xact_id()) on conflict do nothing;
  return null;
end;
$$;

-- The task's own writes.
create function public.release_task_begin()
returns void
language sql
volatile
security definer
set search_path = ''
as $$ select pg_catalog.set_config('qv.release_batch', 'on', true); $$;

create function public.release_busy(fn text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select from public.release_tasks) then
    raise exception '%: busy', fn using errcode = 'P0422',
      detail = 'a publication or its undoing is half done: continue it or discard it in the panel';
  end if;
end;
$$;

-- ─────────────────────────────────────────────── a batch of rows ─────────────────────────────────────────────

-- The rows of release_changes of a publication, of one table and one kind of change, with ids between lo and hi, as
-- rows of the table: their key (`key`), what they were (`before`) or what undoing took (`after`). $1 rid, $2 lo, $3 hi,
-- $4 op.
create function public.release_change_rows(tbl text, side text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select format('select r.* from public.release_changes c
                  cross join lateral jsonb_populate_record(null::public.%1$I, c.%2$I) r
                 where c.release_id = $1 and c.id between $2 and $3 and c.table_name = %1$L and c.op = $4',
                tbl, side);
$$;

-- Writes the atlas changes of a publication with ids between lo and hi (a segment per table and kind of change, in
-- the order of the ids, or the opposite when going back), checks the rows it wrote and gives back public's digests
-- moved by them. `how`: publish (each row as the draft has it), revert (each row as before the publication, keeping in
-- `after` what it replaces), discard (the same without keeping it) or redo (back to `after`).
create function public.release_batch(rid integer, lo bigint, hi bigint, how text, digests jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  seg record;
  t record;
  keys text;
  src text;
  on_k text;
  on_s text;
  cols text;
  dcols text;
  n bigint;
  bad bigint;
  dg_before jsonb;
  dg_after jsonb;
  gone boolean;
begin
  if how is null or how not in ('publish', 'revert', 'discard', 'redo') then
    raise exception 'release_batch: how has to be publish, revert, discard or redo';
  end if;
  for seg in
    select c.table_name as tbl, c.op, count(*) as n
      from public.release_changes c
     where c.release_id = rid and c.id between lo and hi
       and c.table_name in (select x.tbl from public.release_tables() x where x.batched)
     group by c.table_name, c.op
     order by case when how in ('publish', 'redo') then min(c.id) else -max(c.id) end
  loop
    select * into t from public.release_tables() x where x.tbl = seg.tbl;
    keys := public.release_change_rows(t.tbl, 'key');
    on_k := (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k);
    on_s := (select string_agg(format('p.%1$I = s.%1$I', k), ' and ') from unnest(t.pk) k);
    cols := (select string_agg(format('%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i));
    dcols := (select string_agg(format('p.%I', c), ', ' order by i)
                from unnest(public.release_digest_columns(t.tbl)) with ordinality as u (c, i));
    -- What each key ends as: a row (src) or nothing.
    gone := (how = 'publish' and seg.op = 'delete') or (how in ('revert', 'discard') and seg.op = 'insert')
            or (how = 'redo' and seg.op = 'delete');
    src := case how
             when 'publish' then format('select d.* from (%s) k join draft.%I d on %s', keys, t.tbl,
                                        (select string_agg(format('d.%1$I = k.%1$I', k), ' and ')
                                           from unnest(t.pk) k))
             when 'redo' then public.release_change_rows(t.tbl, 'after')
             else public.release_change_rows(t.tbl, 'before') end;

    execute format('select jsonb_build_array(count(*), coalesce(sum(pg_catalog.hashtextextended(x::text, 0)), 0))
                      from (select %s from (%s) k join public.%I p on %s) x', dcols, keys, t.tbl, on_k)
      into dg_before using rid, lo, hi, seg.op;
    if how = 'revert' and seg.op in ('insert', 'update') then
      execute format('update public.release_changes c set after = x.img
                        from (select c.id, to_jsonb(p) as img from public.release_changes c
                               cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
                               join public.%1$I p on %2$s
                              where c.release_id = $1 and c.id between $2 and $3 and c.table_name = %1$L
                                and c.op = $4) x
                       where c.id = x.id', t.tbl, on_k)
        using rid, lo, hi, seg.op;
    end if;

    if gone then
      execute format('delete from public.%I p using (%s) k where %s', t.tbl, keys, on_k)
        using rid, lo, hi, seg.op;
    elsif seg.op = 'update' then
      execute format('update public.%1$I p set (%2$s) = row(%3$s) from (%4$s) s where %5$s', t.tbl,
                     (select string_agg(format('%I', c), ', ' order by i)
                        from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk))),
                     (select string_agg(format('s.%I', c), ', ' order by i)
                        from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk))),
                     src, on_s)
        using rid, lo, hi, seg.op;
    else
      execute format('insert into public.%1$I (%2$s) overriding system value select %2$s from (%3$s) s',
                     t.tbl, cols, src)
        using rid, lo, hi, seg.op;
    end if;
    get diagnostics n = row_count;
    -- (a row of the draft that is not there, or a key that is not where the plan left it: something wrote meanwhile)
    if n <> seg.n then
      raise exception 'release_batch: changed' using errcode = 'P0422',
        detail = format('%s: %s rows to %s, %s written', t.tbl, seg.n, seg.op, n);
    end if;

    if gone then
      execute format('select count(*) from (%s) k join public.%I p on %s', keys, t.tbl, on_k)
        into bad using rid, lo, hi, seg.op;
    else
      execute format('select count(*) from (%s) s left join public.%I p on %s
                       where p.%I is null or row(%s) is distinct from row(%s)',
                     src, t.tbl, on_s, t.pk[1],
                     (select string_agg(format('p.%I', c), ', ' order by i)
                        from unnest(t.cols) with ordinality as u (c, i)),
                     (select string_agg(format('s.%I', c), ', ' order by i)
                        from unnest(t.cols) with ordinality as u (c, i)))
        into bad using rid, lo, hi, seg.op;
    end if;
    if bad > 0 then
      -- (it never should: a trigger of public that changes what it is given would do it)
      raise exception 'release_batch: % rows of % are not what they should be after writing them', bad, t.tbl;
    end if;
    execute format('select jsonb_build_array(count(*), coalesce(sum(pg_catalog.hashtextextended(x::text, 0)), 0))
                      from (select %s from (%s) k join public.%I p on %s) x', dcols, keys, t.tbl, on_k)
      into dg_after using rid, lo, hi, seg.op;
    digests := public.release_digest_shift(digests, t.tbl, dg_after, dg_before);
  end loop;
  return digests;
end;
$$;

-- Writes the plan of a publication, a pass at a time: each pass reads the keys of one atlas table in order, those of
-- the draft (what is new, parents first, and what changed, with its «before») or those of public (what left, children
-- first), at most four batches of keys a call. Only the tables whose digests differ are read.
create function public.release_review(rid integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.release_tasks;
  budget integer := public.release_batch_size() * 4;
  pass jsonb;
  x record;
  sch text;
  after_key jsonb;
  key_row text;
  key_json text;
  order_by text;
  from_where text;
  n integer;
  hi jsonb;
  ins integer;
  upd integer;
  del integer;
  ids record;
begin
  select * into t from public.release_tasks r where r.release_id = rid for update;
  while budget > 0 and t.review is not null loop
    pass := t.review -> 'passes' -> ((t.review ->> 'pass')::integer);
    if pass is null then
      t.review := null;
      exit;
    end if;
    sch := pass ->> 0;
    after_key := case when jsonb_typeof(t.review -> 'after') = 'object' then t.review -> 'after' end;
    select * into x from public.release_tables() r where r.tbl = pass ->> 1;
    key_row := format('row(%s)', (select string_agg(format('s.%I', k), ', ' order by i)
                                    from unnest(x.pk) with ordinality as u (k, i)));
    key_json := (select string_agg(format('%L, s.%I', k, k), ', ' order by i)
                   from unnest(x.pk) with ordinality as u (k, i));
    order_by := (select string_agg(format('s.%I', k), ', ' order by i) from unnest(x.pk) with ordinality as u (k, i));
    -- The keys of this call: after the last one read ($2) and up to the one it reads to ($3), as typed values.
    from_where := format('%I.%I s where %s', sch, x.tbl, concat_ws(' and ',
      case when after_key is not null then format('%s > row(%s)', key_row,
        (select string_agg(format('($2 ->> %L)::%s', k, pg_catalog.format_type(a.atttypid, a.atttypmod)), ', '
                           order by i)
           from unnest(x.pk) with ordinality as u (k, i)
           join pg_catalog.pg_attribute a on a.attrelid = format('public.%I', x.tbl)::regclass and a.attname = k))
      end, '%s'));
    execute format('with k as (select %s from %s order by %s limit $1)
                    select (select count(*) from k), (select jsonb_build_object(%s) from k s order by %s desc limit 1)',
                   (select string_agg(format('s.%I', k), ', ') from unnest(x.pk) k), format(from_where, 'true'),
                   order_by, key_json, replace(order_by, ',', ' desc,'))
      into n, hi using budget, after_key;
    from_where := format(from_where, format('%s <= row(%s)', key_row,
      (select string_agg(format('($3 ->> %L)::%s', k, pg_catalog.format_type(a.atttypid, a.atttypmod)), ', '
                         order by i)
         from unnest(x.pk) with ordinality as u (k, i)
         join pg_catalog.pg_attribute a on a.attrelid = format('public.%I', x.tbl)::regclass and a.attname = k)));
    ins := 0;
    upd := 0;
    del := 0;
    if n > 0 and sch = 'draft' then
      execute format(
        'with w as (insert into public.release_changes (release_id, table_name, op, key)
                    select $1, %L, ''insert'', jsonb_build_object(%s) from %s
                       and not exists (select from public.%I p where %s)
                     order by %s returning id)
         select count(*), min(id), max(id) from w',
        x.tbl, key_json, from_where, x.tbl,
        (select string_agg(format('p.%1$I = s.%1$I', k), ' and ') from unnest(x.pk) k), order_by)
        into ids using rid, after_key, hi;
      ins := ids.count;
      t.last_change := greatest(t.last_change, ids.max);
      if exists (select from unnest(x.cols) c where not (c = any (x.pk))) then
        execute format(
          'with w as (insert into public.release_changes (release_id, table_name, op, key, before)
                      select $1, %L, ''update'', jsonb_build_object(%s), to_jsonb(p) from %s
                         and row(%s) is distinct from row(%s)
                       order by %s returning id)
           select count(*), min(id), max(id) from w',
          x.tbl, key_json,
          replace(from_where, format('draft.%I s where', x.tbl),
                  format('draft.%1$I s join public.%1$I p on %2$s where', x.tbl,
                         (select string_agg(format('p.%1$I = s.%1$I', k), ' and ') from unnest(x.pk) k))),
          (select string_agg(format('p.%I', c), ', ') from unnest(x.cols) c),
          (select string_agg(format('s.%I', c), ', ') from unnest(x.cols) c), order_by)
          into ids using rid, after_key, hi;
        upd := ids.count;
        t.last_change := greatest(t.last_change, ids.max);
      end if;
    elsif n > 0 then
      execute format(
        'with w as (insert into public.release_changes (release_id, table_name, op, key, before)
                    select $1, %L, ''delete'', jsonb_build_object(%s), to_jsonb(s) from %s
                       and not exists (select from draft.%I d where %s)
                     order by %s returning id)
         select count(*), min(id), max(id) from w',
        x.tbl, key_json, from_where, x.tbl,
        (select string_agg(format('d.%1$I = s.%1$I', k), ' and ') from unnest(x.pk) k), order_by)
        into ids using rid, after_key, hi;
      del := ids.count;
      t.last_change := greatest(t.last_change, ids.max);
    end if;
    t.total := t.total + ins + upd + del;
    t.tables := jsonb_set(t.tables, array[x.tbl], (t.tables -> x.tbl) || jsonb_build_object(
                  'reviewed', (t.tables -> x.tbl ->> 'reviewed')::bigint + n,
                  'insert', (t.tables -> x.tbl ->> 'insert')::bigint + ins,
                  'update', (t.tables -> x.tbl ->> 'update')::bigint + upd,
                  'delete', (t.tables -> x.tbl ->> 'delete')::bigint + del));
    budget := budget - n;
    t.review := case when budget = 0 then jsonb_set(t.review, '{after}', hi)
                     else t.review || jsonb_build_object('pass', (t.review ->> 'pass')::integer + 1, 'after', null)
                end;
  end loop;
  update public.release_tasks r
     set review = t.review, tables = t.tables, total = t.total, last_change = t.last_change
   where r.release_id = rid;
end;
$$;

-- Moves the written rows of each table by the atlas rows of the task with ids between lo and hi (`by`: 1 or -1).
create function public.release_task_moved(rid integer, lo bigint, hi bigint, by_n integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.release_tasks t
     set tables = t.tables || coalesce((
           select jsonb_object_agg(m.tbl, (t.tables -> m.tbl)
                    || jsonb_build_object('done', (t.tables -> m.tbl ->> 'done')::bigint + by_n * m.n))
             from (select c.table_name as tbl, count(*) as n from public.release_changes c
                    where c.release_id = rid and c.id between lo and hi
                      and c.table_name in (select x.tbl from public.release_tables() x where x.batched)
                    group by c.table_name) m), '{}'::jsonb)
   where t.release_id = rid;
$$;

-- The task as the panel shows it: while a publication reviews the atlas, how many keys it read of how many; then how
-- many atlas rows it moves and how many are written (undoing: taken back), by table. Nothing here counts the plan.
create function public.release_task_json(rid integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (select * from public.release_tasks x where x.release_id = rid),
  c as (
    select e.key as tbl, (e.value ->> 'ord')::integer as ord,
           case when t.review is not null then (e.value ->> 'review')::bigint
                else (e.value ->> 'insert')::bigint + (e.value ->> 'update')::bigint
                     + (e.value ->> 'delete')::bigint end as total,
           (e.value ->> case when t.review is not null then 'reviewed' else 'done' end)::bigint as done
      from t cross join lateral jsonb_each(t.tables) e
  ),
  s as (select coalesce(sum(c.total), 0) as total, coalesce(sum(c.done), 0) as done from c)
  select jsonb_build_object(
           'releaseId', t.release_id, 'kind', t.kind, 'title', r.title, 'undoing', t.undoing,
           'startedAt', t.started_at, 'startedBy', t.started_by, 'total', s.total, 'done', s.done,
           'tables', coalesce((select jsonb_agg(jsonb_build_object('table', c.tbl, 'total', c.total, 'done', c.done)
                                                order by c.ord) from c), '[]'::jsonb),
           'stage', case when t.undoing then 'discarding'
                         when t.review is not null then 'review'
                         when s.done >= s.total then 'finish'
                         else 'batches' end)
    from t cross join s join public.releases r on r.id = t.release_id;
$$;

create function public.release_task()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select public.release_task_json(t.release_id) from public.release_tasks t; $$;

-- The task a step, finish or discard is for, locked: the one in course, of that publication and kind.
create function public.release_task_for(fn text, p jsonb, task_kind text)
returns public.release_tasks
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.release_tasks;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'id') is distinct from 'number'
     or jsonb_typeof(p -> 'by') is distinct from 'string' or length(btrim(p ->> 'by')) not between 1 and 320 then
    raise exception '%: invalid', fn using errcode = 'P0422', detail = 'p needs id and by';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  perform public.release_task_begin();
  select * into t from public.release_tasks x
   where x.release_id = (p ->> 'id')::integer and x.kind = task_kind for update;
  if t.release_id is null then
    raise exception '%: no_task', fn using errcode = 'P0422',
      detail = format('there is no %s of %s half done', task_kind, p ->> 'id');
  end if;
  return t;
end;
$$;

-- What could write behind the task's back changed since it started (a trigger taken off or put again, a migration,
-- other settings to read the rows as text): what the task knows may not hold. Nothing else writes while there is a
-- task (release_note_write()), so this is all there is to check between calls.
create function public.release_task_still(fn text, rid integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.release_digest_key() is distinct from (select t.digest_key from public.release_tasks t
                                                   where t.release_id = rid)
     or public.release_shape() is distinct from (select r.shape from public.releases r where r.id = rid) then
    raise exception '%: changed', fn using errcode = 'P0422',
      detail = 'the tables changed since it started: only discarding is left';
  end if;
end;
$$;

-- ───────────────────────────────────────────────── publishing ─────────────────────────────────────────────────

create or replace function public.publish_release(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  fp text;
  rid integer;
  wanted text[];
  missing text;
  found text;
  t record;
  keys_p text;
  cmp_p text;
  cmp_d text;
  dg_draft jsonb;
  dg_public jsonb;
  draft_schema jsonb;
  first_id bigint;
  total integer;
  writes boolean := false;
  passes jsonb;
  atlas jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object'
     or jsonb_typeof(p -> 'fingerprint') is distinct from 'string'
     or jsonb_typeof(p -> 'title') is distinct from 'string'
     or length(btrim(p ->> 'title')) not between 1 and 300
     or jsonb_typeof(p -> 'schemaVersion') is distinct from 'number'
     or jsonb_typeof(p -> 'checks') is distinct from 'object'
     or length((p -> 'checks')::text) > 200000
     or jsonb_typeof(p -> 'by') is distinct from 'string'
     or length(btrim(p ->> 'by')) not between 1 and 320
     or (p ? 'marks' and jsonb_typeof(p -> 'marks') is distinct from 'array') then
    raise exception 'publish_release: invalid' using errcode = 'P0422',
      detail = 'p needs fingerprint, title, schemaVersion, checks and by';
  end if;
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = 'there is no draft schema';
  end if;

  -- One publication (or undoing) at a time.
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  perform public.release_busy('publish_release');
  drop table if exists pg_temp.release_t;
  create temporary table release_t on commit drop as select * from public.release_tables();
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  execute 'lock table '
          || (select string_agg(format('draft.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ' in share row exclusive mode';

  -- One pass over each schema: the fingerprint the panel showed, and public's digests before publishing.
  dg_draft := public.release_digests('draft');
  dg_public := public.release_digests('public');
  fp := public.release_digests_fingerprint(dg_public, dg_draft);
  if p ->> 'fingerprint' is distinct from fp then
    raise exception 'publish_release: fingerprint' using errcode = 'P0409',
      detail = 'the draft or what is published changed since the panel showed it';
  end if;
  select string_agg(d.name || ' ' || d.problem, '; ') into found from public.draft_drift() d;
  if found is not null then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = found;
  end if;
  draft_schema := (select m.value from draft.content_meta m where m.key = 'schema_version');
  if draft_schema is distinct from p -> 'schemaVersion' then
    raise exception 'publish_release: schema_version' using errcode = 'P0422',
      detail = format('the draft is of version %s and the Worker understands %s',
                      coalesce(draft_schema::text, 'none'), p ->> 'schemaVersion');
  end if;
  wanted := array['phone', 'answers']
            || coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'marks', '[]')) as x),
                        '{}');
  select string_agg(w, ', ' order by w) into missing
    from (select distinct w from unnest(wanted) w) w
   where not exists (select from public.release_marks m where m.fingerprint = fp and m.mark = w.w);
  if missing is not null then
    raise exception 'publish_release: marks' using errcode = 'P0422', detail = missing;
  end if;
  if (p -> 'checks' -> 'blocking') is distinct from '0'::jsonb
     or (p -> 'checks' -> 'ready') is distinct from 'true'::jsonb then
    raise exception 'publish_release: blocked' using errcode = 'P0422',
      detail = 'the review list has rules that stop it, or it is not done';
  end if;

  -- What the database checks again by itself: nothing of content/unpublished.json (the list the draft was imported
  -- with) goes back to the site, and IMAIOS is never published.
  with u as (
    select x ->> 'kind' as kind, x ->> 'id' as id
      from jsonb_array_elements(coalesce((select m.value from draft.content_meta m where m.key = 'unpublished'),
                                         '[]'::jsonb)) as x
  )
  select string_agg(u.kind || ' ' || u.id, ', ' order by u.kind, u.id) into found from u
   where (u.kind = 'note' and exists (select from draft.notes n where n.id = u.id or n.code = u.id or n.slug = u.id))
      or (u.kind = 'quiz' and exists (select from draft.quizzes z where z.id = u.id))
      or (u.kind = 'deck' and exists (select from draft.anki_decks k where k.id = u.id or k.name = u.id))
      or (u.kind = 'image'
          and (exists (select from draft.notes n where strpos(n.document ->> 'html', u.id) > 0)
               or exists (select from draft.anki_cards c
                           where strpos(c.front_html, u.id) > 0 or strpos(c.back_html, u.id) > 0)
               or exists (select from draft.quiz_questions q where strpos(q.document::text, u.id) > 0)));
  if found is not null then
    raise exception 'publish_release: unpublished' using errcode = 'P0422', detail = found;
  end if;
  select string_agg(x, ', ' order by x) into found from (
    select 'card ' || coalesce(d.code, d.guid) as x
      from draft.anki_notes d left join public.anki_notes o on o.guid = d.guid
     where o.hash is distinct from d.hash
       and (d.fields::text ~* 'imaios' or array_to_string(d.tags, ' ') ~* 'imaios')
    union all
    select 'article ' || d.id from draft.notes d left join public.notes o on o.id = d.id
     where o.hash is distinct from d.hash and d.document::text ~* 'imaios'
    union all
    select 'test ' || d.id from draft.quizzes d left join public.quizzes o on o.id = d.id
     where o.hash is distinct from d.hash
       and (d.title ~* 'imaios' or d.document::text ~* 'imaios'
            or exists (select from draft.quiz_questions q where q.quiz_id = d.id and q.document::text ~* 'imaios'))
    union all
    select 'deck ' || d.id from draft.anki_decks d left join public.anki_decks o on o.id = d.id
     where o.name is distinct from d.name and d.name ~* 'imaios'
    limit 20) z;
  if found is not null then
    raise exception 'publish_release: imaios' using errcode = 'P0422', detail = found;
  end if;
  -- «Atlas anatomía»: a term or a plate that is not searchable yet, or words of plates that are gone (an import that
  -- stopped before the end), would go to the students as they are.
  found := nullif(concat_ws(', ',
             (select nullif(count(*), 0) || ' terms' from draft.plate_terms x where x.words is null),
             (select nullif(count(*), 0) || ' plates' from draft.plates x where x.title_words is null),
             nullif(draft.plate_unused_words(), 0) || ' unused words'), '');
  if found is not null then
    raise exception 'publish_release: plates' using errcode = 'P0422', detail = found;
  end if;

  rid := coalesce((select max(r.id) from public.releases r), 0) + 1;
  insert into public.releases (id, status, title, schema_version, fingerprint, before_fingerprint, before_digests,
                               shape, checks, published_by)
  values (rid, 'publishing', btrim(p ->> 'title'), (p ->> 'schemaVersion')::integer, fp,
          public.release_digests_fingerprint(dg_public), dg_public, public.release_shape(), p -> 'checks',
          btrim(p ->> 'by'));

  -- The plan of the atlas is written by the first steps (release_review()), in the order the steps write it: what is
  -- new and what changed (parents first), what left (children first), each with its «before». Only the tables whose
  -- digests differ are read: their counts say how many keys there are to read.
  select coalesce(jsonb_agg(jsonb_build_array('draft', x.tbl) order by x.ord), '[]'::jsonb)
           || coalesce(jsonb_agg(jsonb_build_array('public', x.tbl) order by x.ord desc), '[]'::jsonb),
         coalesce(jsonb_object_agg(x.tbl, jsonb_build_object(
           'ord', x.ord, 'review', (dg_draft -> x.tbl ->> 0)::bigint + (dg_public -> x.tbl ->> 0)::bigint,
           'reviewed', 0, 'insert', 0, 'update', 0, 'delete', 0, 'done', 0)), '{}'::jsonb)
    into passes, atlas
    from pg_temp.release_t x
   where x.batched and dg_draft -> x.tbl is distinct from dg_public -> x.tbl;
  first_id := coalesce((select max(c.id) from public.release_changes c), 0) + 1;
  total := 0;
  writes := jsonb_array_length(passes) > 0;

  -- A draft equal to what is published (but how it was imported, content_meta, which alone is no change: as
  -- draft_pending_changes() and the panel count; and the columns publishing decides) is no publication. A digest
  -- that differs without reading a decided column says it at once; only if none does are the tables compared.
  if not writes then
    writes := exists (select from pg_temp.release_t x
                       where not x.batched and x.tbl <> 'content_meta'
                         and not (public.release_digest_columns(x.tbl) && x.decided)
                         and dg_draft -> x.tbl is distinct from dg_public -> x.tbl);
  end if;
  if not writes then
    for t in select * from pg_temp.release_t x where not x.batched and x.tbl <> 'content_meta' order by x.ord loop
      keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
      cmp_p := (select 'row(' || string_agg(format('p.%I', c), ', ') || ')' from unnest(t.cols) c
                 where not (c = any (t.decided)));
      cmp_d := (select 'row(' || string_agg(format('d.%I', c), ', ') || ')' from unnest(t.cols) c
                 where not (c = any (t.decided)));
      execute format(
        'select exists (select from draft.%1$I d where not exists (select from public.%1$I p where %2$s))
             or exists (select from public.%1$I p where not exists (select from draft.%1$I d where %2$s))
             or exists (select from public.%1$I p join draft.%1$I d on %2$s where %3$s is distinct from %4$s)',
        t.tbl, keys_p, cmp_p, cmp_d)
        into writes;
      exit when writes;
    end loop;
    if not writes then
      raise exception 'publish_release: empty' using errcode = 'P0422', detail = 'the draft is what is published';
    end if;
  end if;

  insert into public.release_tasks (release_id, kind, started_by, draft_digests, digests, digest_key, first_change,
                                    last_change, cursor_id, total, review, tables)
  values (rid, 'publish', btrim(p ->> 'by'), dg_draft, dg_public, public.release_digest_key(), first_id,
          first_id - 1, first_id - 1, total,
          case when jsonb_array_length(passes) > 0 then jsonb_build_object('passes', passes, 'pass', 0, 'after', null) end,
          atlas);
  return jsonb_build_object('id', rid, 'title', btrim(p ->> 'title'), 'task', public.release_task_json(rid));
end;
$$;

create function public.publish_release_step(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  t public.release_tasks := public.release_task_for('publish_release_step', p, 'publish');
  hi bigint;
  uq_table text;
  uq_name text;
  uq_detail text;
begin
  if t.undoing then
    raise exception 'publish_release_step: discarding' using errcode = 'P0422',
      detail = 'it is being discarded: only discarding goes on';
  end if;
  perform public.release_task_still('publish_release_step', t.release_id);
  if t.review is not null then
    perform public.release_review(t.release_id);
  elsif t.cursor_id < t.last_change then
    hi := coalesce((select c.id from public.release_changes c
                     where c.release_id = t.release_id and c.id > t.cursor_id
                     order by c.id offset public.release_batch_size() - 1 limit 1), t.last_change);
    begin
      t.digests := public.release_batch(t.release_id, t.cursor_id + 1, hi, 'publish', t.digests);
    exception when unique_violation then
      get stacked diagnostics uq_table = table_name, uq_name = constraint_name, uq_detail = pg_exception_detail;
      raise exception 'publish_release_step: unique' using errcode = 'P0422',
        detail = format('%s (%s): %s', uq_table, uq_name, uq_detail);
    end;
    update public.release_tasks x set digests = t.digests, cursor_id = hi where x.release_id = t.release_id;
    perform public.release_task_moved(t.release_id, t.cursor_id + 1, hi, 1);
  end if;
  return public.release_task_json(t.release_id);
end;
$$;

create function public.publish_release_finish(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  task public.release_tasks := public.release_task_for('publish_release_finish', p, 'publish');
  rid integer := task.release_id;
  found text;
  t record;
  keys_p text;
  keys_d text;
  keys_k text;
  key_of text;
  cmp_p text;
  cmp_d text;
  vals text;
  sets text;
  vjoin text;
  n bigint;
  counts jsonb := '{}'::jsonb;
  dg_draft jsonb;
  dg_public jsonb;
  dg_after jsonb;
  result jsonb;
  seq record;
  uq_table text;
  uq_name text;
  uq_detail text;
begin
  if task.undoing then
    raise exception 'publish_release_finish: discarding' using errcode = 'P0422',
      detail = 'it is being discarded: only discarding goes on';
  end if;
  if task.review is not null or task.cursor_id < task.last_change then
    raise exception 'publish_release_finish: pending' using errcode = 'P0422',
      detail = 'rows of the atlas are not written yet';
  end if;
  perform public.release_task_still('publish_release_finish', rid);
  drop table if exists pg_temp.release_t;
  create temporary table release_t on commit drop as select * from public.release_tables();
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  execute 'lock table '
          || (select string_agg(format('draft.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ' in share row exclusive mode';

  -- The draft is the one publish_release() read, and public is what the steps left (nobody else wrote meanwhile).
  dg_draft := task.draft_digests;
  dg_public := task.digests;

  -- Only the last publication can be undone: the «before» of the older ones is not needed any more.
  delete from public.release_changes c where c.release_id <> rid;

  -- The versions (docs/plan/areas/publicacion-y-anuncios.md, section 3), decided here against what is published, not
  -- copied from the draft (where each import gave its own). An article keeps its version if what the reader sees did
  -- not change (its version_hash); if it did, the next one after the highest it ever had, also through a publication
  -- that was undone, so that a number is never given twice. An article that comes back (taken off with npm run
  -- unpublish) goes on from the version it had. A question goes up when its document changes; its answer version
  -- (the version since which its answer is the same) moves with it only when what it asks or its answer changed.
  drop table if exists pg_temp.release_v_notes, pg_temp.release_v_quiz_questions;
  create temporary table release_v_notes on commit drop as
  select d.id,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version
              else greatest(coalesce(b.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.published_at
              else coalesce(b.published_at, h.published_at, now()) end as published_at,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version_at
              else now() end as version_at
    from draft.notes d
    left join public.notes o on o.id = d.id
    left join public.unpublished_note_versions k on o.id is null and k.note_id = d.id
    left join public.release_versions h on h.kind = 'note' and h.key = d.id
    cross join lateral (
      select case when o.id is not null then o.version else k.version end as version,
             case when o.id is not null then o.version_hash else k.version_hash end as version_hash,
             case when o.id is not null then o.published_at else k.published_at end as published_at,
             case when o.id is not null then o.version_at else k.version_at end as version_at
    ) b;
  create temporary table release_v_quiz_questions on commit drop as
  select d.quiz_id, d.id,
         case when o.id is not null and o.document = d.document then o.version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when o.id is not null and o.document = d.document then o.answer_version
              -- (a version above the published one was given by a publication that was undone, and its answers may
              -- be to another key: from here on they do not count either)
              when o.id is not null and coalesce(h.version, 0) <= o.version
                   and public.release_question_class(o.document, d.document) <> 'answer'
                then o.answer_version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as answer_version
    from draft.quiz_questions d
    left join public.quiz_questions o on o.quiz_id = d.quiz_id and o.id = d.id
    left join public.release_versions h on h.kind = 'question' and h.key = d.quiz_id || '/' || d.id;
  analyze pg_temp.release_v_notes;
  analyze pg_temp.release_v_quiz_questions;

  -- What the steps wrote (a table whose digests did not differ was not read: nothing of it changed).
  for t in select * from pg_temp.release_t x where x.batched order by x.ord loop
    counts := counts || jsonb_build_object(t.tbl, jsonb_build_object(
      'insert', coalesce((task.tables -> t.tbl ->> 'insert')::bigint, 0),
      'update', coalesce((task.tables -> t.tbl ->> 'update')::bigint, 0),
      'delete', coalesce((task.tables -> t.tbl ->> 'delete')::bigint, 0)));
  end loop;

  -- The rest, as publish_release wrote everything before (Revisión de cero, 1.7, parte 3: in a block that says which
  -- key collided if a value that has to be unique goes from a piece that leaves or changes to one that comes in).
  begin
  -- An article that comes back would take its version from unpublished_note_versions (its trigger, step 1.5): it was
  -- decided above, so that row goes now (and comes back if the publication is undone).
  with x as (
    delete from public.unpublished_note_versions k
     where exists (select from draft.notes d where d.id = k.note_id)
       and not exists (select from public.notes o where o.id = k.note_id)
    returning k.*
  )
  insert into public.release_changes (release_id, table_name, op, key, before)
  select rid, 'unpublished_note_versions', 'delete', jsonb_build_object('note_id', x.note_id), to_jsonb(x) from x;

  for t in select * from pg_temp.release_t x where not x.batched order by x.ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    execute format(
      'with x as (insert into public.%1$I as x (%2$s) overriding system value select %3$s from draft.%1$I d%4$s
                   where not exists (select from public.%1$I p where %5$s) returning x.*)
       insert into public.release_changes (release_id, table_name, op, key)
       select $1, %6$L, ''insert'', %7$s from x',
      t.tbl, (select string_agg(format('%I', c), ', ') from unnest(t.cols) c), vals, vjoin, keys_p, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl], jsonb_build_object('insert', n, 'update', 0, 'delete', 0));
  end loop;

  for t in select * from pg_temp.release_t x where not x.batched order by x.ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, p.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    cmp_p := (select 'row(' || string_agg(format('p.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    cmp_d := (select 'row(' || string_agg(format('d.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    sets := (select string_agg(format('%I', c), ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    if sets is null then
      continue;
    end if;
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    execute format(
      'insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %1$L, ''update'', %2$s, to_jsonb(p)
         from public.%1$I p join draft.%1$I d on %3$s where %4$s is distinct from %5$s',
      t.tbl, key_of, keys_p, cmp_p, cmp_d)
      using rid;
    get diagnostics n = row_count;
    if n > 0 then
      keys_k := (select string_agg(format('k.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
      execute format(
        'update public.%1$I p set (%2$s) = row(%3$s)
           from (select k.* from public.release_changes c
                  cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
                 where c.release_id = $1 and c.table_name = %1$L and c.op = ''update'') k
           join draft.%1$I d on %4$s%5$s
          where %6$s',
        t.tbl, sets, vals, keys_k, vjoin,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k))
        using rid;
    end if;
    counts := jsonb_set(counts, array[t.tbl, 'update'], to_jsonb(n));
  end loop;

  for t in select * from pg_temp.release_t x where not x.batched order by x.ord desc loop
    keys_d := (select string_agg(format('d.%1$I = p.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    execute format(
      'with x as (delete from public.%1$I p where not exists (select from draft.%1$I d where %2$s) returning p.*)
       insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %3$L, ''delete'', %4$s, to_jsonb(x) from x',
      t.tbl, keys_d, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl, 'delete'], to_jsonb(n));
  end loop;
  exception when unique_violation then
    get stacked diagnostics uq_table = table_name, uq_name = constraint_name, uq_detail = pg_exception_detail;
    raise exception 'publish_release_finish: unique' using errcode = 'P0422',
      detail = format('%s (%s): %s', uq_table, uq_name, uq_detail);
  end;

  if not exists (select from jsonb_each(counts) e
                  where e.key <> 'content_meta'
                    and (e.value ->> 'insert')::bigint + (e.value ->> 'update')::bigint
                        + (e.value ->> 'delete')::bigint > 0) then
    raise exception 'publish_release_finish: empty' using errcode = 'P0422',
      detail = 'the draft is what is published';
  end if;

  -- Revisión de cero (1.7, parte 3): the sequences of the published tables go on after what came from the draft, in
  -- public as in the draft.
  for seq in select pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) as pub,
                    pg_catalog.pg_get_serial_sequence(format('draft.%I', x.tbl), a.attname) as drf
               from pg_temp.release_t x
               join pg_catalog.pg_attribute a on a.attrelid = format('public.%I', x.tbl)::regclass
                and a.attnum > 0 and not a.attisdropped
              where pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) is not null loop
    if seq.drf is not null then
      execute format('select pg_catalog.setval(%L, greatest(p.last_value, d.last_value), p.is_called or d.is_called)
                        from %s p, %s d', seq.pub, seq.pub, seq.drf);
    end if;
  end loop;

  -- The highest versions, for the next publications (also the ones of what left: if it comes back, it goes on).
  insert into public.release_versions as h (kind, key, version, published_at)
  select 'note', x.id, x.version, x.published_at from (
    select o.id, o.version, o.published_at
      from (select distinct c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'notes' and c.op in ('insert', 'update')) w
      join public.notes o on o.id = w.id
     where o.version is not null
    union all
    select c.before ->> 'id', (c.before ->> 'version')::integer, (c.before ->> 'published_at')::timestamptz
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'notes' and c.op = 'delete' and c.before ->> 'version' is not null
  ) x
  on conflict (kind, key) do update
    set version = greatest(h.version, excluded.version), published_at = coalesce(h.published_at, excluded.published_at)
  where h.version < excluded.version or h.published_at is null;
  insert into public.release_versions as h (kind, key, version)
  select 'question', x.k, x.version from (
    select o.quiz_id || '/' || o.id as k, o.version
      from (select distinct c.key ->> 'quiz_id' as quiz_id, c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'quiz_questions' and c.op in ('insert', 'update')) w
      join public.quiz_questions o on o.quiz_id = w.quiz_id and o.id = w.id
    union all
    select (c.before ->> 'quiz_id') || '/' || (c.before ->> 'id'), (c.before ->> 'version')::integer
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'quiz_questions' and c.op = 'delete'
  ) x
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version)
  where h.version < excluded.version;

  -- The draft ends equal to what is published: the versions decided here, and the record of cards moved and taken
  -- out (which each schema writes by itself; reset_draft() copies it the same way).
  update draft.notes d set version = o.version, published_at = o.published_at, version_at = o.version_at
    from public.notes o
   where o.id = d.id and row(d.version, d.published_at, d.version_at) is distinct from
                         row(o.version, o.published_at, o.version_at);
  update draft.quiz_questions d set version = o.version, answer_version = o.answer_version
    from public.quiz_questions o
   where o.quiz_id = d.quiz_id and o.id = d.id
     and row(d.version, d.answer_version) is distinct from row(o.version, o.answer_version);
  delete from draft.anki_card_changes where true;
  insert into draft.anki_card_changes select * from public.anki_card_changes;
  perform pg_catalog.setval('draft.anki_card_change_seq', s.last_value, s.is_called)
     from public.anki_card_change_seq s;

  -- What this call wrote is what the draft has, every column, and public's digests after it are the ones the steps
  -- left moved by those rows (the steps checked theirs).
  dg_after := dg_public;
  for t in select * from pg_temp.release_t x where not x.batched order by x.ord loop
    continue when (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint
                  + (counts -> t.tbl ->> 'delete')::bigint = 0;
    if (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint > 0 then
      execute format(
        'select string_agg(c.key::text, '', '' order by c.key::text)
           from public.release_changes c
          cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
           left join public.%1$I p on %2$s
           left join draft.%1$I d on %3$s
          where c.release_id = $1 and c.table_name = %1$L and c.op in (''insert'', ''update'')
            and (p.%4$I is null or d.%4$I is null or row(%5$s) is distinct from row(%6$s))',
        t.tbl,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        (select string_agg(format('d.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        t.pk[1],
        (select string_agg(format('p.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)),
        (select string_agg(format('d.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)))
        into found using rid;
      if found is not null then
        raise exception 'publish_release_finish: after publishing, the draft is not what is published: % %',
          t.tbl, left(found, 500);
      end if;
    end if;
    dg_after := public.release_digest_shift(dg_after, t.tbl,
                  public.release_rows_digest(rid, t.tbl, array['insert', 'update', 'delete'], 'current'),
                  public.release_rows_digest(rid, t.tbl, array['update', 'delete'], 'before'));
  end loop;
  -- Revisión de cero (1.7, parte 5): public's digests after it have to be the draft's; where a digest reads a decided
  -- column (quiz_questions.version and answer_version), its number of rows.
  select string_agg(x.tbl, ', ' order by x.ord) into found
    from pg_temp.release_t x
   where case when public.release_digest_columns(x.tbl) && x.decided
              then dg_after -> x.tbl -> 0 is distinct from dg_draft -> x.tbl -> 0
              else dg_after -> x.tbl is distinct from dg_draft -> x.tbl end;
  if found is not null then
    raise exception 'publish_release_finish: after publishing, the draft is not what is published: %', found;
  end if;

  -- The marks were for the draft that was just published.
  delete from public.release_marks where true;
  delete from public.release_tasks x where x.release_id = rid;
  update public.releases r
     set status = 'published', published_at = now(), changes = counts, public_digests = dg_after,
         public_fingerprint = public.release_digests_fingerprint(dg_after)
   where r.id = rid
  returning jsonb_build_object('id', r.id, 'title', r.title, 'publishedAt', r.published_at, 'changes', r.changes)
    into result;
  return result;
end;
$$;

create function public.publish_release_discard(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  t public.release_tasks := public.release_task_for('publish_release_discard', p, 'publish');
  lo bigint;
  hi bigint;
  result jsonb;
begin
  -- The plan not written yet goes first (it is only a plan), then what the steps wrote, each with its plan rows.
  if t.last_change > t.cursor_id then
    hi := coalesce((select c.id from public.release_changes c
                     where c.release_id = t.release_id and c.id > t.cursor_id
                     order by c.id offset public.release_batch_size() * 4 - 1 limit 1), t.last_change);
    delete from public.release_changes c where c.release_id = t.release_id and c.id > t.cursor_id and c.id <= hi;
    t.last_change := case when hi >= t.last_change then t.cursor_id else t.last_change end;
    update public.release_tasks x set undoing = true, review = null, last_change = t.last_change
     where x.release_id = t.release_id;
  elsif t.cursor_id >= t.first_change then
    lo := coalesce((select c.id from public.release_changes c
                     where c.release_id = t.release_id and c.id <= t.cursor_id
                     order by c.id desc offset public.release_batch_size() - 1 limit 1), t.first_change);
    t.digests := public.release_batch(t.release_id, lo, t.cursor_id, 'discard', t.digests);
    perform public.release_task_moved(t.release_id, lo, t.cursor_id, -1);
    delete from public.release_changes c where c.release_id = t.release_id and c.id between lo and t.cursor_id;
    t.cursor_id := lo - 1;
    t.last_change := t.cursor_id;
    update public.release_tasks x
       set undoing = true, review = null, digests = t.digests, cursor_id = t.cursor_id, last_change = t.last_change
     where x.release_id = t.release_id;
  end if;
  if t.last_change >= t.first_change then
    return public.release_task_json(t.release_id);
  end if;
  -- Everything back: public is what it was, and the publication goes (the one before is the last again).
  if t.digests is distinct from (select r.before_digests from public.releases r where r.id = t.release_id) then
    raise exception 'publish_release_discard: after discarding, public is not what it was before';
  end if;
  result := public.release_task_json(t.release_id) || jsonb_build_object('stage', 'discarded', 'undoing', true,
                                                                          'done', 0);
  delete from public.releases r where r.id = t.release_id;
  return result;
end;
$$;

-- ───────────────────────────────────────────────── undoing ─────────────────────────────────────────────────

-- Takes back what publication r wrote in the tables not in batches (and puts back the versions of the articles taken
-- off it brought back), checks that public's digests (dg_now, moved by this) are the ones before it, and marks it
-- reverted. The counts of the atlas come in `counts`.
create function public.release_revert_rest(rid integer, dg_now jsonb, by_whom text, counts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.releases%rowtype;
  t record;
  keys text;
  n bigint;
  dg_after jsonb;
  touched jsonb := '{}'::jsonb;
  tbl text;
  result jsonb;
begin
  select * into r from public.releases x where x.id = rid;
  drop table if exists pg_temp.release_t;
  create temporary table release_t on commit drop as select * from public.release_tables();

  -- The rows the publication left, by table, before taking them back (to check what is put back, below).
  for tbl in select distinct c.table_name from public.release_changes c
              where c.release_id = r.id and c.table_name <> 'unpublished_note_versions'
                and c.table_name not in (select x.tbl from pg_temp.release_t x where x.batched) loop
    touched := touched || jsonb_build_object(tbl,
                 public.release_rows_digest(r.id, tbl, array['insert', 'update'], 'current'));
  end loop;

  -- The opposite of publishing, in the opposite order: what it deleted comes back (parents first), what it updated
  -- goes back to its «before» (parents first), what it inserted goes (children first).
  for t in select * from pg_temp.release_t x where not x.batched order by x.ord loop
    execute format(
      'insert into public.%1$I (%2$s) overriding system value select %3$s from public.release_changes c
         cross join lateral jsonb_populate_record(null::public.%1$I, c.before) r
        where c.release_id = $1 and c.table_name = %4$L and c.op = ''delete''',
      t.tbl, (select string_agg(format('%I', c), ', ') from unnest(t.cols) c),
      (select string_agg(format('r.%I', c), ', ') from unnest(t.cols) c), t.tbl)
      using r.id;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl], jsonb_build_object('insert', n, 'update', 0, 'delete', 0));
  end loop;
  for t in select * from pg_temp.release_t x where not x.batched order by x.ord loop
    if not exists (select from unnest(t.cols) c where not (c = any (t.pk))) then
      continue;
    end if;
    keys := (select string_agg(format('p.%1$I = r.%1$I', k), ' and ') from unnest(t.pk) k);
    execute format(
      'update public.%1$I p set (%2$s) = row(%3$s)
         from (select r.* from public.release_changes c
                 cross join lateral jsonb_populate_record(null::public.%1$I, c.before) r
                where c.release_id = $1 and c.table_name = %4$L and c.op = ''update'') r
        where %5$s',
      t.tbl,
      (select string_agg(format('%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)
        where not (c = any (t.pk))),
      (select string_agg(format('r.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)
        where not (c = any (t.pk))),
      t.tbl, keys)
      using r.id;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl, 'update'], to_jsonb(n));
  end loop;
  for t in select * from pg_temp.release_t x where not x.batched order by x.ord desc loop
    keys := (select string_agg(format('p.%1$I = r.%1$I', k), ' and ') from unnest(t.pk) k);
    execute format(
      'delete from public.%1$I p
        using (select r.* from public.release_changes c
                 cross join lateral jsonb_populate_record(null::public.%1$I, c.key) r
                where c.release_id = $1 and c.table_name = %2$L and c.op = ''insert'') r
        where %3$s',
      t.tbl, t.tbl, keys)
      using r.id;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl, 'delete'], to_jsonb(n));
  end loop;
  insert into public.unpublished_note_versions
  select x.* from public.release_changes c
   cross join lateral jsonb_populate_record(null::public.unpublished_note_versions, c.before) x
   where c.release_id = r.id and c.table_name = 'unpublished_note_versions' and c.op = 'delete';

  -- Public's digests now: the ones it had, without the rows the publication left and with the ones put back. They
  -- have to be the ones before the publication.
  dg_after := dg_now;
  for tbl in select e.key from jsonb_each(touched) e loop
    dg_after := public.release_digest_shift(dg_after, tbl,
                  public.release_rows_digest(r.id, tbl, array['insert', 'update', 'delete'], 'current'),
                  touched -> tbl);
  end loop;
  if r.before_digests is null or dg_after is distinct from r.before_digests then
    raise exception 'revert_release: after undoing, public is not what it was before the publication';
  end if;
  delete from public.release_changes c where c.release_id = r.id;
  delete from public.release_marks where true;
  delete from public.release_tasks x where x.release_id = r.id;
  update public.releases x set status = 'reverted', reverted_at = now(), reverted_by = by_whom
   where x.id = r.id
  returning jsonb_build_object('id', x.id, 'revertedAt', x.reverted_at, 'changes', counts) into result;
  return result;
end;
$$;

create or replace function public.revert_release(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  r public.releases%rowtype;
  found text;
  dg_now jsonb;
  first_id bigint;
  last_id bigint;
  total integer;
  atlas jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'id') is distinct from 'number'
     or jsonb_typeof(p -> 'by') is distinct from 'string' or length(btrim(p ->> 'by')) not between 1 and 320 then
    raise exception 'revert_release: invalid' using errcode = 'P0422', detail = 'p needs id and by';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  perform public.release_busy('revert_release');
  perform public.release_task_begin();
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from public.release_tables() x)
          || ', public.unpublished_note_versions in share row exclusive mode';

  select * into r from public.releases x order by x.id desc limit 1;
  if r.id is null or r.id <> (p ->> 'id')::integer then
    raise exception 'revert_release: not_last' using errcode = 'P0422',
      detail = format('the last publication is %s', coalesce(r.id::text, 'none'));
  end if;
  if r.status <> 'published' then
    raise exception 'revert_release: reverted' using errcode = 'P0422', detail = 'it was undone already';
  end if;
  -- (before public_changed: a migration also changes the fingerprint, and this says why)
  if public.release_shape() is distinct from r.shape then
    raise exception 'revert_release: migrated' using errcode = 'P0422',
      detail = 'a migration changed the published tables after it';
  end if;
  dg_now := public.release_digests('public');
  -- (a publication without digests is one from before step 1.7, part 5, that the migration could not bring over:
  -- public had changed after it)
  if r.public_digests is null or dg_now is distinct from r.public_digests then
    select string_agg(format('%s %s (%s)', u.kind, u.item_id, u.done_at), ', ' order by u.done_at) into found
      from public.unpublish_log u where u.done_at >= r.published_at;
    raise exception 'revert_release: public_changed' using errcode = 'P0422',
      detail = coalesce('taken off after it: ' || found, 'public changed after it');
  end if;

  -- (what the publication moved of each atlas table, from its own count: an index of the plan, read once)
  select coalesce(sum(x.n), 0), min(x.lo), max(x.hi),
         coalesce(jsonb_object_agg(x.tbl, jsonb_build_object('ord', x.ord, 'insert', x.i, 'update', x.u, 'delete', x.d,
                                                             'done', 0)) filter (where x.tbl is not null), '{}'::jsonb)
    into total, first_id, last_id, atlas
    from (select c.table_name as tbl, b.ord, count(*) as n, min(c.id) as lo, max(c.id) as hi,
                 count(*) filter (where c.op = 'insert') as i, count(*) filter (where c.op = 'update') as u,
                 count(*) filter (where c.op = 'delete') as d
            from public.release_changes c
            join public.release_tables() b on b.tbl = c.table_name and b.batched
           where c.release_id = r.id
           group by c.table_name, b.ord) x;
  if total = 0 then
    return public.release_revert_rest(r.id, dg_now, btrim(p ->> 'by'), '{}'::jsonb);
  end if;
  insert into public.release_tasks (release_id, kind, started_by, digests, digest_key, first_change, last_change,
                                    cursor_id, total, tables)
  values (r.id, 'revert', btrim(p ->> 'by'), dg_now, public.release_digest_key(), first_id, last_id, last_id + 1,
          total, atlas);
  return jsonb_build_object('id', r.id, 'task', public.release_task_json(r.id));
end;
$$;

-- The next atlas rows below the cursor (an older publication has its atlas rows among the others: the batch counts
-- only the atlas ones).
create function public.release_batch_below(rid integer, below bigint, floor_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.id from public.release_changes c
                    where c.release_id = rid and c.id < below and c.id >= floor_id
                      and c.table_name in (select x.tbl from public.release_tables() x where x.batched)
                    order by c.id desc offset public.release_batch_size() - 1 limit 1), floor_id);
$$;

create function public.revert_release_step(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  t public.release_tasks := public.release_task_for('revert_release_step', p, 'revert');
  lo bigint;
begin
  if t.undoing then
    raise exception 'revert_release_step: discarding' using errcode = 'P0422',
      detail = 'it is being discarded: only discarding goes on';
  end if;
  perform public.release_task_still('revert_release_step', t.release_id);
  if t.cursor_id > t.first_change then
    lo := public.release_batch_below(t.release_id, t.cursor_id, t.first_change);
    update public.release_tasks x
       set digests = public.release_batch(t.release_id, lo, t.cursor_id - 1, 'revert', t.digests), cursor_id = lo
     where x.release_id = t.release_id;
    perform public.release_task_moved(t.release_id, lo, t.cursor_id - 1, 1);
  end if;
  return public.release_task_json(t.release_id);
end;
$$;

create function public.revert_release_finish(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  t public.release_tasks := public.release_task_for('revert_release_finish', p, 'revert');
  counts jsonb;
begin
  if t.undoing then
    raise exception 'revert_release_finish: discarding' using errcode = 'P0422',
      detail = 'it is being discarded: only discarding goes on';
  end if;
  if t.cursor_id > t.first_change then
    raise exception 'revert_release_finish: pending' using errcode = 'P0422',
      detail = 'rows of the atlas are not taken back yet';
  end if;
  perform public.release_task_still('revert_release_finish', t.release_id);
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from public.release_tables() x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  -- What the steps took back (the opposite of what the publication did).
  select coalesce(jsonb_object_agg(e.key, jsonb_build_object('insert', e.value -> 'delete', 'update',
                                                             e.value -> 'update', 'delete', e.value -> 'insert')), '{}')
    into counts
    from jsonb_each(t.tables) e;
  return public.release_revert_rest(t.release_id, t.digests, btrim(p ->> 'by'), counts);
end;
$$;

create function public.revert_release_discard(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  t public.release_tasks := public.release_task_for('revert_release_discard', p, 'revert');
  hi bigint;
  result jsonb;
begin
  if t.cursor_id <= t.last_change then
    hi := coalesce((select c.id from public.release_changes c
                     where c.release_id = t.release_id and c.id >= t.cursor_id and c.id <= t.last_change
                       and c.table_name in (select x.tbl from public.release_tables() x where x.batched)
                     order by c.id offset public.release_batch_size() - 1 limit 1), t.last_change);
    t.digests := public.release_batch(t.release_id, t.cursor_id, hi, 'redo', t.digests);
    perform public.release_task_moved(t.release_id, t.cursor_id, hi, -1);
    update public.release_changes c set after = null
     where c.release_id = t.release_id and c.id between t.cursor_id and hi and c.after is not null;
    t.cursor_id := hi + 1;
  end if;
  if t.cursor_id <= t.last_change then
    update public.release_tasks x set undoing = true, digests = t.digests, cursor_id = t.cursor_id
     where x.release_id = t.release_id;
    return public.release_task_json(t.release_id);
  end if;
  -- Everything back: public is what the publication left, and it can be undone again.
  if t.digests is distinct from (select r.public_digests from public.releases r where r.id = t.release_id) then
    raise exception 'revert_release_discard: after discarding, public is not what the publication left';
  end if;
  result := public.release_task_json(t.release_id) || jsonb_build_object('stage', 'discarded', 'undoing', true,
                                                                          'done', 0);
  delete from public.release_tasks x where x.release_id = t.release_id;
  return result;
end;
$$;

-- ───────────────────────────────────────── the rest refuses while there is a task ─────────────────────────────────

-- A publication half done is not in the log (and does not change the content version); one being undone is still
-- published, but cannot be undone again meanwhile.
create or replace function public.release_log(max_rows integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('releases', coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'title', r.title, 'schemaVersion', r.schema_version,
      'publishedAt', r.published_at, 'publishedBy', r.published_by,
      'revertedAt', r.reverted_at, 'revertedBy', r.reverted_by, 'changes', r.changes,
      'canRevert', r.status = 'published'
                   and r.id = (select max(x.id) from public.releases x where x.status <> 'publishing')
                   and not exists (select from public.release_tasks))
    order by r.id desc), '[]'::jsonb))
    from (select * from public.releases x where x.status <> 'publishing' order by x.id desc
           limit least(greatest(coalesce(max_rows, 50), 1), 500)) r;
$$;

create or replace function public.set_release_mark(fingerprint text, mark text, checked boolean, checked_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
begin
  if exists (select from public.release_tasks)
     and checked is distinct from exists (select from public.release_marks r
                                           where r.fingerprint = set_release_mark.fingerprint
                                             and r.mark = set_release_mark.mark) then
    perform public.release_busy('set_release_mark');
  end if;
  if fingerprint is distinct from public.release_fingerprint() then
    raise exception 'set_release_mark: the draft changed' using errcode = 'P0409';
  end if;
  if checked then
    insert into public.release_marks as r (fingerprint, mark, checked_by)
    values (set_release_mark.fingerprint, set_release_mark.mark, btrim(set_release_mark.checked_by))
    on conflict on constraint release_marks_pkey do nothing;
  else
    delete from public.release_marks r
     where r.fingerprint = set_release_mark.fingerprint and r.mark = set_release_mark.mark;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('mark', r.mark, 'checkedBy', r.checked_by,
                                                      'checkedAt', r.checked_at) order by r.mark)
                     from public.release_marks r where r.fingerprint = set_release_mark.fingerprint), '[]'::jsonb);
end;
$$;

-- ───────────────────────────────────────── the draft over a migration ────────────────────────────────────────

-- Fills the draft's tables (empty, or emptied here) with the rows of the same tables of schema `src`: public's, or the
-- draft's of before a migration (rebuild_draft()). Parents before children, with the draft's triggers off (the rows come
-- whole); the triggers public has off stay off, and the sequences go on from `src`'s.
create function public.draft_copy(src text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  select array_agg(m.name order by m.name) into tables from public.draft_mirror() m where m.kind = 'table';
  if tables is null then
    return counts;
  end if;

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
    execute format('insert into draft.%1$I (%2$s) %3$s select %2$s from %5$I.%1$I %4$s',
                   t, cols,
                   case when exists (select from pg_catalog.pg_attribute a
                                      where a.attrelid = format('public.%I', t)::regclass
                                        and a.attidentity <> '' and not a.attisdropped)
                        then 'overriding system value' else '' end,
                   case when keys is null then '' else 'order by ' || keys end, src);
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

  -- (a sequence `src` does not have yet goes on from public's)
  for r in select m.name from public.draft_mirror() m where m.kind = 'sequence' loop
    execute format('select pg_catalog.setval(%L, s.last_value, s.is_called) from %s s',
                   format('draft.%I', r.name),
                   coalesce(to_regclass(format('%I.%I', src, r.name))::text, format('public.%I', r.name)));
  end loop;
  -- And the identity sequences (each table has its own, made by LIKE … INCLUDING IDENTITY): the rows came with their
  -- values, so the next one has to start after them, as in `src`.
  for r in select m.name as tbl, a.attname
             from public.draft_mirror() m
             join pg_catalog.pg_attribute a on a.attrelid = m.oid and a.attnum > 0 and not a.attisdropped
            where m.kind = 'table' and a.attidentity <> '' loop
    execute format('select pg_catalog.setval(%L, s.last_value, s.is_called) from %s s',
                   pg_catalog.pg_get_serial_sequence(format('draft.%I', r.tbl), r.attname),
                   pg_catalog.pg_get_serial_sequence(format('%I.%I', src, r.tbl), r.attname));
  end loop;
  return counts;
end;
$$;

-- reset_draft() as before, but not while there is a task.
CREATE OR REPLACE FUNCTION public.reset_draft()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '55s'
AS $function$
declare
  tables text;
begin
  perform public.release_busy('reset_draft');
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    raise exception 'reset_draft: there is no draft schema (run public.rebuild_draft())';
  end if;
  select string_agg(format('public.%I', m.name), ', ' order by m.name) into tables
    from public.draft_mirror() m where m.kind = 'table';
  if tables is not null then
    execute 'lock table ' || tables || ' in share mode';
  end if;
  return public.draft_copy('public');
end;
$function$;

-- Why the draft cannot be kept over this migration, or null: the draft's rows go whole into the new draft only if
-- every table has the columns of public's (same names, order, types, collations and generated expressions) and this
-- transaction wrote no content that every table records (a migration that fills public would be taken back by the
-- next publication). A column
-- that is new would get a value nobody imported, one that leaves would lose the draft's.
create function public.draft_cannot_keep()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p_public text := public.draft_pattern('public');
  p_draft text := public.draft_pattern('draft');
  changed text;
begin
  if exists (select from public.release_writes w where w.xid = pg_catalog.pg_current_xact_id_if_assigned()) then
    return 'this transaction wrote content, and the draft would take it back';
  end if;
  -- A table remade by the migration (created like the old one, filled and renamed) has no trigger yet: what it wrote
  -- there is not in release_writes.
  select string_agg(format('%s.%s', g.sch, g.tbl), ', ' order by g.sch, g.tbl) into changed
    from public.release_watch_gaps() g;
  if changed is not null then
    return 'the writes to ' || changed || ' are not seen (no release_note_write that fires always)';
  end if;
  with tables as (
    select 'public' as sch, m.name, m.oid from public.draft_mirror() m where m.kind = 'table'
    union all
    select 'draft', c.relname::text, c.oid
      from pg_catalog.pg_class c
     where c.relnamespace = 'draft'::regnamespace and c.relkind in ('r', 'p')
  ),
  shapes as (
    select t.sch, t.name,
           string_agg(format('%I %s%s%s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
                             coalesce(' collate ' || (select l.collname from pg_catalog.pg_collation l
                                                       where l.oid = a.attcollation and a.attcollation <> 100), ''),
                             case when a.attgenerated = '' then ''
                                  else ' generated ' || regexp_replace(pg_catalog.pg_get_expr(d.adbin, d.adrelid),
                                         case t.sch when 'public' then p_public else p_draft end, '@.\1', 'g') end),
                      ', ' order by a.attnum) as shape
      from tables t
      join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     group by t.sch, t.name
  )
  select string_agg(coalesce(p.name, d.name), ', ' order by coalesce(p.name, d.name)) into changed
    from (select * from shapes where sch = 'public') p
    full join (select * from shapes where sch = 'draft') d on d.name = p.name
   where p.shape is distinct from d.shape;
  if changed is not null then
    return 'the columns of ' || changed || ' changed';
  end if;
  return null;
end;
$$;

-- rebuild_draft() as before, but a draft with changes that are not published is kept over a migration that changes
-- only what it makes again (functions, triggers, privileges, indexes, constraints): the draft is made again from
-- public's catalog and filled with its own rows of before, instead of public's. Never while there is a task.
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
  why text;
  keep boolean := false;
  privilege text;
  has_service boolean := exists (select from pg_catalog.pg_roles where rolname = 'service_role');
  has_anon boolean := exists (select from pg_catalog.pg_roles where rolname = 'anon');
  draft_ns oid;
  result jsonb;
begin
  perform public.release_busy('rebuild_draft');
  -- An import to the draft that has not committed yet would write into the tables set aside or dropped below, and its
  -- rows would be lost without a word: wait for it (up to the session's lock_timeout) and keep the next ones out.
  select string_agg(format('draft.%I', c.relname), ', ' order by c.relname) into def
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'draft' and c.relkind in ('r', 'p');
  if def is not null then
    execute 'lock table ' || def || ' in share mode';
    def := null;
  end if;
  if coalesce(current_setting('qv.discard_draft', true), '') <> 'on' then
    select string_agg(format('%s (%s)', x.tbl, x.rows), ', ' order by x.tbl) into def
      from public.draft_pending_changes() x;
    if def is not null then
      why := public.draft_cannot_keep();
      if why is not null then
        raise exception 'rebuild_draft: the draft has changes that are not published (%) and cannot be kept (%): publish them, or discard them with reset_draft(), before migrating; a migration that means to lose them says so first with «set local qv.discard_draft = ''on''»',
          def, why;
      end if;
      keep := true;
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

  -- The draft kept waits aside until the new one takes its rows.
  if keep then
    alter schema draft rename to draft_kept;
  else
    drop schema if exists draft cascade;
  end if;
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
  if keep then
    result := public.draft_copy('draft_kept');
    drop schema draft_kept cascade;
  else
    result := public.reset_draft();
  end if;
  -- Every table the draft copies is one that publishing takes (it has a primary key, its columns can be compared, and
  -- the foreign keys do not go in a circle). A migration that adds one that is not stops here, in its own test,
  -- instead of the owner's next publication (or undoing).
  perform from public.release_tables();
  return result;
end;
$function$;

-- ────────────────────────────────────────────── the hidden atlas ─────────────────────────────────────────────

-- Whether the atlas is hidden: a publication or undoing that writes it is half done. The one object of public the
-- draft's copies of the atlas functions read (draft_drift() allows it).
create function public.plates_hidden()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select from public.release_tasks t where t.total > 0 or t.review is not null); $$;

-- For the Worker: why the atlas answers empty.
create function public.plates_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select jsonb_build_object('updating', public.plates_hidden()); $$;

create or replace function public.plate_books()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'title', b.title, 'shortTitle', b.short_title, 'edition', b.edition, 'language', b.language,
           'subject', b.subject, 'plateCount', (select count(*) from public.plates p where p.book_id = b.id))
         order by b.position, b.id collate "C"), '[]'::jsonb)
    from public.plate_books b
   where not public.plates_hidden();
$$;

create or replace function public.plate_detail(plate_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', p.id, 'bookId', p.book_id, 'bookTitle', b.title, 'bookShortTitle', b.short_title,
           'edition', b.edition, 'plateCode', p.plate_code, 'printedPage', p.printed_page, 'title', p.title,
           'section', p.section,
           'image', jsonb_build_object('media', p.image_key, 'width', p.width, 'height', p.height),
           'thumb', jsonb_build_object('media', p.thumb_key),
           'marks', p.marks,
           'terms', coalesce((
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                      'text', t.text, 'place', t.place, 'marks', to_jsonb(t.marks), 'number', t.number,
                      'abbr', t.abbr, 'lang', t.lang, 'display', t.display))
                    order by t.ord)
               from public.plate_terms t where t.plate_id = p.id), '[]'::jsonb))
    from public.plates p
    join public.plate_books b on b.id = p.book_id
   where p.id = plate_detail.plate_id and not public.plates_hidden();
$$;

-- The search itself goes on as plate_search_all(); search_plates() is it, or nothing (and why) while the atlas is
-- hidden.
alter function public.search_plates(text, text[], text, integer, integer, boolean) rename to plate_search_all;

create function public.search_plates(query text, books text[] default null, subject text default null,
                                     after integer default 0, max_results integer default 24,
                                     literal boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.plates_hidden()
              then jsonb_build_object('query', btrim(public.plate_clip(query)), 'corrected', null, 'total', 0,
                                      'similar', 0, 'books', '[]'::jsonb, 'synonyms', null, 'plates', '[]'::jsonb,
                                      'next', null, 'updating', true)
              else public.plate_search_all(query, books, subject, after, max_results, literal) end;
$$;

-- ──────────────────────────────────────────────── the draft ──────────────────────────────────────────────────

-- draft_drift() as before, but a copy may read public.plates_hidden().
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
  -- A copy that still reads or writes public (the objects shared: the text search configuration public.es, and
  -- public.plates_hidden(), whether the atlas is hidden while publishing).
  -- Any word «public» counts, in capitals, quoted, with spaces before the dot or in a string (format('%I.%I',
  -- 'public', …)): rebuild_draft() only rewrites `public.<object>` as pg_get_*def writes it.
  select 'guard', i.object || ' ' || i.name,
         'points to public: ' || substring(regexp_replace(i.value, '\mpublic\.(es|plates_hidden)\M', '', 'g')
                                           from '(?i)("?\mpublic\M"?(?:\s*\.\s*"?[a-z0-9_]+)?)')
    from dra i where regexp_replace(i.value, '\mpublic\.(es|plates_hidden)\M', '', 'g') ~* '\mpublic\M'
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

insert into public.draft_exclusions (kind, name, reason) values
  ('table', 'release_tasks', 'The publication or undoing half done (publishing in batches), not content.'),
  ('function', 'release_batch_size', 'Publishing tool (publishing in batches).'),
  ('function', 'release_busy', 'Publishing tool (publishing in batches).'),
  ('function', 'release_task_begin', 'Publishing tool (publishing in batches).'),
  ('function', 'release_change_rows', 'Publishing tool (publishing in batches).'),
  ('function', 'release_batch', 'Publishing tool (publishing in batches): writes from the draft.'),
  ('function', 'release_batch_below', 'Publishing tool (publishing in batches).'),
  ('function', 'release_review', 'Publishing tool (publishing in batches): reads the draft.'),
  ('function', 'release_task_moved', 'Publishing tool (publishing in batches).'),
  ('function', 'release_task_json', 'Publishing tool (publishing in batches).'),
  ('function', 'release_task', 'Publishing tool (publishing in batches).'),
  ('function', 'release_task_for', 'Publishing tool (publishing in batches).'),
  ('function', 'release_task_still', 'Publishing tool (publishing in batches).'),
  ('function', 'release_revert_rest', 'Publishing tool (publishing in batches).'),
  ('function', 'publish_release_step', 'Publishing (in batches): reads the draft.'),
  ('function', 'publish_release_finish', 'Publishing (in batches): reads the draft.'),
  ('function', 'publish_release_discard', 'Publishing (in batches).'),
  ('function', 'revert_release_step', 'Undoing a publication (in batches).'),
  ('function', 'revert_release_finish', 'Undoing a publication (in batches).'),
  ('function', 'revert_release_discard', 'Undoing a publication (in batches).'),
  ('function', 'plates_hidden', 'Shared with the draft: whether a publication is writing the atlas.'),
  ('function', 'plates_status', 'Whether a publication is writing the atlas.'),
  ('function', 'draft_copy', 'Draft tool.'),
  ('function', 'draft_cannot_keep', 'Draft tool.');

do $$
declare
  fns text[] := array[
    'public.release_tables()', 'public.release_batch_size()', 'public.release_busy(text)',
    'public.release_task_begin()', 'public.release_change_rows(text, text)',
    'public.release_batch(integer, bigint, bigint, text, jsonb)', 'public.release_batch_below(integer, bigint, bigint)',
    'public.release_review(integer)', 'public.release_task_moved(integer, bigint, bigint, integer)',
    'public.release_task_json(integer)', 'public.release_task()', 'public.release_task_for(text, jsonb, text)',
    'public.release_task_still(text, integer)', 'public.release_revert_rest(integer, jsonb, text, jsonb)',
    'public.publish_release_step(jsonb)', 'public.publish_release_finish(jsonb)',
    'public.publish_release_discard(jsonb)', 'public.revert_release_step(jsonb)',
    'public.revert_release_finish(jsonb)', 'public.revert_release_discard(jsonb)', 'public.plates_hidden()',
    'public.plates_status()', 'public.search_plates(text, text[], text, integer, integer, boolean)',
    'public.plate_search_all(text, text[], text, integer, integer, boolean)', 'public.draft_copy(text)',
    'public.draft_cannot_keep()'];
  -- What the Worker calls.
  served text[] := array[
    'public.release_task()', 'public.publish_release_step(jsonb)', 'public.publish_release_finish(jsonb)',
    'public.publish_release_discard(jsonb)', 'public.revert_release_step(jsonb)',
    'public.revert_release_finish(jsonb)', 'public.revert_release_discard(jsonb)', 'public.plates_status()',
    'public.search_plates(text, text[], text, integer, integer, boolean)'];
  f text;
begin
  revoke all on public.release_tasks from public;
  for f in select unnest(fns) loop
    execute format('revoke all on function %s from public', f);
  end loop;
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.release_tasks from anon, authenticated;
    for f in select unnest(fns) loop
      execute format('revoke all on function %s from anon, authenticated', f);
    end loop;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    revoke all on public.release_tasks from service_role;
    for f in select unnest(fns) loop
      execute format(case when f = any (served) then 'grant execute on function %s to service_role'
                          else 'revoke all on function %s from service_role' end, f);
    end loop;
  end if;
end $$;

select public.rebuild_draft();
