-- The degree's curriculum («La carrera»): one row with the whole curriculum as the API gives it (every course with its
-- credits, semester and what it requires), written by the importer in the draft (`--only-curriculum`) and published
-- with everything else, generically (one more table of draft_mirror()). Only the Worker reads, as service_role,
-- through curriculum(); RLS on and no policies, nothing for anon or authenticated.
--
-- Additive: a table and functions. The last publication stays undoable, as in 20261209000000_plates.sql.

do $$
declare
  r public.releases%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from public.release_tables() x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  select * into r from public.releases x order by x.id desc limit 1;
  if r.id is not null and r.status = 'published' and r.public_digests is not null and r.before_digests is not null
     and public.release_shape() is not distinct from r.shape
     and public.release_digests('public') is not distinct from r.public_digests then
    perform set_config('qv.undoable_release', r.id::text, true);
  end if;
end $$;

create table public.curriculum (
  -- One curriculum: the row is always the same one.
  id smallint primary key default 1 check (id = 1),
  document jsonb not null check (jsonb_typeof(document) = 'object' and jsonb_typeof(document -> 'courses') = 'array'),
  hash text not null check (length(hash) between 1 and 128)
);
alter table public.curriculum enable row level security;

create function public.curriculum()
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select x.document from public.curriculum x where x.id = 1;
$function$;

-- What the importer writes; false when the curriculum was already this one.
create function public.save_curriculum(document jsonb, hash text)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if exists (select from public.curriculum x where x.id = 1 and x.hash = save_curriculum.hash) then
    return false;
  end if;
  insert into public.curriculum (id, document, hash) values (1, save_curriculum.document, save_curriculum.hash)
  on conflict (id) do update set document = excluded.document, hash = excluded.hash;
  return true;
end;
$function$;

-- Review of a publication: whether the draft's curriculum is new, different from public's or gone.
create function public.release_curriculum_changes()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  result jsonb;
begin
  if to_regclass('draft.curriculum') is null then
    return jsonb_build_object('change', null);
  end if;
  execute $sql$
    select jsonb_build_object('change', case
             when d.hash is not null and p.hash is null then 'added'
             when d.hash is null and p.hash is not null then 'removed'
             when d.hash <> p.hash then 'changed' end)
      from (select 1) one
      left join draft.curriculum d on d.id = 1
      left join public.curriculum p on p.id = 1
  $sql$ into result;
  return result;
end;
$function$;

insert into public.draft_exclusions (kind, name, reason) values
  ('function', 'release_curriculum_changes', 'Review of a publication: compares the draft''s curriculum with public''s.');

revoke all on public.curriculum from public;
revoke all on function public.curriculum(), public.save_curriculum(jsonb, text), public.release_curriculum_changes()
  from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.curriculum from anon, authenticated;
    revoke all on function public.curriculum(), public.save_curriculum(jsonb, text),
      public.release_curriculum_changes() from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    -- Only through its functions.
    revoke all on public.curriculum from service_role;
    grant execute on function public.curriculum(), public.save_curriculum(jsonb, text),
      public.release_curriculum_changes() to service_role;
  end if;
end $$;

-- The last publication, marked at the beginning, gets the new shape and its digests with this table empty.
do $$
declare
  v_id integer := nullif(current_setting('qv.undoable_release', true), '')::integer;
  r public.releases%rowtype;
  now_d jsonb;
  before_d jsonb;
  added text[] := array['curriculum'];
begin
  if v_id is null then
    return;
  end if;
  select * into r from public.releases x where x.id = v_id;
  now_d := public.release_digests('public');
  if r.id is null or r.status <> 'published' or (now_d - added) is distinct from r.public_digests
     or exists (select from unnest(added) a where now_d -> a is distinct from '[0, 0]'::jsonb) then
    return;
  end if;
  before_d := r.before_digests || (select jsonb_object_agg(a, now_d -> a) from unnest(added) a);
  update public.releases x
     set shape = public.release_shape(),
         public_digests = now_d,
         before_digests = before_d,
         public_fingerprint = public.release_digests_fingerprint(now_d),
         before_fingerprint = public.release_digests_fingerprint(before_d)
   where x.id = r.id;
  perform set_config('qv.undoable_release', '', true);
end $$;

select public.rebuild_draft();
