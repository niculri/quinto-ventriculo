-- The announcement suggested for the next publication, saved by the importer beside the draft (`--announce-title`,
-- `--announce-text`), which «Publicaciones» proposes instead of the automatic one. Additive.
--
--   * public.release_announcement holds at most one row (the last saved wins). It is not material: outside the draft
--     (draft_exclusions), like the announcements.
--   * Publishing takes it away in the same transaction (a trigger on releases, when one becomes `published`), and so
--     does discarding the draft (reset_draft()).
--   * Only the service role, through set_release_announcement() and release_announcement(); the table, not even it.
--
-- Order: this migration, then the Worker and the importer that use it. A Worker before it never calls these
-- functions.

create table public.release_announcement (
  one boolean primary key default true check (one),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null default '' check (length(body) <= 1000),
  saved_at timestamptz not null default now()
);
alter table public.release_announcement enable row level security;

insert into public.draft_exclusions (kind, name, reason) values
  ('table', 'release_announcement', 'The announcement suggested for the next publication: not material.'),
  ('function', 'set_release_announcement', 'The suggested announcement.'),
  ('function', 'release_announcement', 'The suggested announcement.'),
  ('function', 'release_announcement_forget', 'The suggested announcement.');

-- p = { title, body }, with the limits of a published announcement; it replaces the one saved before.
create function public.set_release_announcement(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p) is distinct from 'object'
     or jsonb_typeof(p -> 'title') is distinct from 'string'
     or length(btrim(p ->> 'title')) not between 1 and 160
     or jsonb_typeof(p -> 'body') is distinct from 'string'
     or length(btrim(p ->> 'body')) > 1000 then
    raise exception 'set_release_announcement: invalid' using errcode = '22023';
  end if;
  insert into public.release_announcement as a (one, title, body)
  values (true, btrim(p ->> 'title'), btrim(p ->> 'body'))
  on conflict (one) do update set title = excluded.title, body = excluded.body, saved_at = now();
  return public.release_announcement();
end;
$$;

-- { title, body } or null.
create function public.release_announcement()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('title', a.title, 'body', a.body) from public.release_announcement a;
$$;

create function public.release_announcement_forget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.release_announcement where true;
  return null;
end;
$$;

create trigger release_announcement_forget
  after insert or update of status on public.releases
  for each row when (new.status = 'published')
  execute function public.release_announcement_forget();

-- reset_draft() as before, and the suggested announcement goes with the draft's changes.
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
  delete from public.release_announcement where true;
  return public.draft_copy('public');
end;
$function$;

revoke all on public.release_announcement from public;
revoke all on function public.set_release_announcement(jsonb) from public;
revoke all on function public.release_announcement() from public;
revoke all on function public.release_announcement_forget() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.release_announcement from anon, authenticated;
    revoke all on function public.set_release_announcement(jsonb) from anon, authenticated;
    revoke all on function public.release_announcement() from anon, authenticated;
    revoke all on function public.release_announcement_forget() from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    -- Only through the functions.
    revoke all on public.release_announcement from service_role;
    revoke all on function public.release_announcement_forget() from service_role;
    grant execute on function public.set_release_announcement(jsonb) to service_role;
    grant execute on function public.release_announcement() to service_role;
  end if;
end $$;

select public.rebuild_draft();
