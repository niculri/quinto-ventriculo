-- What «Publicaciones» works with in AWS: the pieces of the content, their versions and what was published. In a schema of
-- its own: only the API's server role reaches it, never a student's.
drop schema if exists publishing cascade;
create schema publishing;

create table publishing.items (
  id text primary key,                          -- 'deck:1700000000001', 'note:AP-A1-S12-04', 'quiz:…', 'course:anatomia-1'
  kind text not null check (kind in ('note','deck','gymkana','quiz','book','card_design','curriculum','course')),
  course_id text,
  assessment_id text,
  position integer not null default 0,
  title text not null,
  live_version integer,                         -- null: never published, or withdrawn
  withdrawn_at timestamptz,
  withdrawn_reason text,
  check (withdrawn_at is null or live_version is null)
);

create table publishing.item_versions (
  item_id text not null references publishing.items(id),
  version integer not null check (version >= 1),
  base_version integer,                         -- what was live when it was prepared; null: nothing was
  content_hash text not null,
  schema_version integer not null,              -- the format its parts are written in
  status text not null default 'preparing' check (status in ('preparing','ready','needs_answer','failed')),
  step text,                                    -- «Comprobando las imágenes, 690 de 1.113»
  attempts smallint not null default 0,
  error text,
  summary jsonb,                                -- counts by kind of change, and students who studied what leaves
  warnings jsonb not null default '[]',
  proposed_news jsonb,                          -- the announcement suggested on upload
  uploaded_by text not null,
  uploaded_at timestamptz not null default now(),
  primary key (item_id, version)
);
alter table publishing.items add foreign key (id, live_version) references publishing.item_versions(item_id, version);

-- The content, stored once by its hash. It may move to S3 later: only this table changes.
create table publishing.parts (
  hash text primary key,
  body jsonb not null
);

-- What a version is made of: a card, a question, an article's section, a course's assessment.
create table publishing.version_entries (
  item_id text not null,
  version integer not null,
  key text not null,                            -- a card: '<guid>:<ord on the site>'; a question: its id
  identity text not null,                       -- the same card through every version, whatever its key
  source_ord smallint,                          -- a card: its number in the .apkg
  code text,                                    -- 'T-A1-S12-03-018'
  deck_id text,
  position integer not null,
  hash text not null references publishing.parts(hash),
  primary key (item_id, version, key),
  unique (item_id, version, identity),
  foreign key (item_id, version) references publishing.item_versions(item_id, version)
);
create index version_entries_code on publishing.version_entries (code) where code is not null;

-- What only the owner can answer before a version is ready.
create table publishing.version_questions (
  item_id text not null,
  version integer not null,
  key text not null,
  old_key text not null,
  answer text check (answer in ('same','other')),
  answered_at timestamptz,
  primary key (item_id, version, key),
  foreign key (item_id, version) references publishing.item_versions(item_id, version)
);

create table publishing.version_images (
  item_id text not null,
  version integer not null,
  image_hash text not null,
  primary key (item_id, version, image_hash),
  foreign key (item_id, version) references publishing.item_versions(item_id, version)
);
create table publishing.withdrawn_images (
  image_hash text primary key,
  reason text not null,
  withdrawn_at timestamptz not null default now()
);

create table publishing.publications (
  id bigint generated always as identity primary key,
  published_by text not null,
  published_at timestamptz not null default now(),
  announcement_id bigint,
  index_status text not null default 'pending' check (index_status in ('pending','written','failed'))
);
create table publishing.publication_items (
  publication_id bigint not null references publishing.publications(id),
  item_id text not null references publishing.items(id),
  action text not null check (action in ('publish','restore','withdraw')),
  from_version integer,
  to_version integer,
  reason text,
  primary key (publication_id, item_id)
);
create index publication_items_item on publishing.publication_items (item_id, publication_id desc);

-- One live owner per card, and today's numbered log with where a card went (to_key).
create table publishing.card_owners (
  key text primary key,
  item_id text not null references publishing.items(id),
  identity text not null,
  deck_id text
);
create index card_owners_item on publishing.card_owners (item_id);
create sequence publishing.card_change_seq;
create table publishing.card_changes (
  key text primary key,
  deck_id text,                                 -- null: it is not on the site
  to_key text,                                  -- the card that takes its progress
  change_id bigint not null default nextval('publishing.card_change_seq'),
  changed_at timestamptz not null default now()
);
create index card_changes_order on publishing.card_changes (change_id);

-- Publishes, restores or withdraws several items at once: all of them or none. batch: [{id, from, to}], to null withdraws.
create function publishing.publish_items(batch jsonb, by_whom text, why text default null) returns bigint
language plpgsql set search_path = publishing, pg_temp as $$
declare
  pub bigint;
  bad text;
begin
  perform pg_advisory_xact_lock(hashtextextended('publish_items', 0));

  create temp table if not exists b (id text primary key, was integer, target integer) on commit drop;
  delete from b;
  insert into b select x->>'id', (x->>'from')::integer, (x->>'to')::integer from jsonb_array_elements(batch) x;

  select b.id into bad from b left join items i on i.id = b.id
   where i.id is null or i.live_version is distinct from b.was limit 1;
  if found then raise exception 'changed_since: %', bad using errcode = 'P0409'; end if;

  select b.id into bad from b left join item_versions v on v.item_id = b.id and v.version = b.target
   where b.target is not null and v.status is distinct from 'ready' limit 1;
  if found then raise exception 'not_ready: %', bad using errcode = 'P0409'; end if;

  -- A version that was never out goes only if it was compared with what is live now.
  select b.id into bad from b join item_versions v on v.item_id = b.id and v.version = b.target
   where v.base_version is distinct from b.was
     and not exists (select 1 from publication_items p where p.item_id = b.id and p.to_version = b.target) limit 1;
  if found then raise exception 'not_ready: %', bad using errcode = 'P0409'; end if;

  select b.id into bad from b join version_images m on m.item_id = b.id and m.version = b.target
    join withdrawn_images w using (image_hash) limit 1;
  if found then raise exception 'withdrawn_image: %', bad using errcode = 'P0409'; end if;

  -- A card another live item owns, unless that item is in the batch and lets it go.
  select o.item_id into bad from b join version_entries e on e.item_id = b.id and e.version = b.target
    join items i on i.id = b.id and i.kind in ('deck','gymkana')
    join card_owners o on o.key = e.key and o.item_id <> b.id
   where not exists (select 1 from b where b.id = o.item_id) limit 1;
  if found then raise exception 'goes_with: %', bad using errcode = 'P0409'; end if;

  create temp table if not exists gone (key text primary key, identity text, deck_id text) on commit drop;
  delete from gone;
  with out as (delete from card_owners o using b where o.item_id = b.id returning o.key, o.identity, o.deck_id)
  insert into gone select * from out;
  insert into card_owners (key, item_id, identity, deck_id)
    select e.key, e.item_id, e.identity, e.deck_id
      from b join items i on i.id = b.id and i.kind in ('deck','gymkana')
      join version_entries e on e.item_id = b.id and e.version = b.target;

  -- Cards that leave, with the one that takes their progress; cards that change deck; cards that come back.
  insert into card_changes as c (key, deck_id, to_key)
    select g.key, o.deck_id, case when o.key is null then n.key end
      from gone g left join card_owners o on o.key = g.key
      left join card_owners n on n.identity = g.identity and n.key <> g.key
     where o.key is null or o.deck_id is distinct from g.deck_id
    on conflict (key) do update set deck_id = excluded.deck_id, to_key = excluded.to_key,
      change_id = nextval('card_change_seq'), changed_at = now();
  update card_changes c set deck_id = o.deck_id, to_key = null, change_id = nextval('card_change_seq'), changed_at = now()
    from card_owners o join b on b.id = o.item_id
   where c.key = o.key and c.deck_id is null;

  insert into publications (published_by) values (by_whom) returning id into pub;
  insert into publication_items (publication_id, item_id, action, from_version, to_version, reason)
    select pub, id, case when target is null then 'withdraw' when target < was then 'restore' else 'publish' end, was, target, why
      from b;
  update items i set live_version = b.target,
      withdrawn_at = case when b.target is null then now() end,
      withdrawn_reason = case when b.target is null then why end
    from b where i.id = b.id;
  -- Another version waiting on these items was compared with what was live before.
  update item_versions v set status = 'preparing', base_version = b.target
    from b where v.item_id = b.id and v.version > greatest(b.target, b.was) and v.status in ('ready','needs_answer');
  return pub;
end $$;

-- RLS without policies: whatever is granted by mistake one day, nobody but service_role reads a row.
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'publishing' loop
    execute format('alter table publishing.%I enable row level security', t);
  end loop;
end $$;
revoke all on all functions in schema publishing from public;
grant usage on schema publishing to service_role;
grant select, insert, update, delete on all tables in schema publishing to service_role;
grant usage on all sequences in schema publishing to service_role;
grant execute on all functions in schema publishing to service_role;
