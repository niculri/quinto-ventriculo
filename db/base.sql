-- What the migrations take for granted, because they were born in Supabase: its roles, its auth schema and the privileges
-- it grants by default on the public schema (everything to anon and authenticated; RLS is what protects). It goes before
-- them in AWS (db/aws/migrate.ts) and in the tests (PGlite). The roles belong to the whole server, not to a database.
-- service_role skips RLS where who creates it can give that away; in AWS nobody can, and db/aws/server.ts lets it in
-- with a policy on each table.
do $$
declare
  r text;
  skips boolean := (select rolsuper or rolbypassrls from pg_roles where rolname = current_user);
begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'supabase_auth_admin'] loop
    if not exists (select from pg_roles where rolname = r) then
      execute format('create role %I nologin %s', r, case when r = 'service_role' and skips then 'bypassrls' else '' end);
    end if;
  end loop;
end $$;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz default now(),
  last_sign_in_at timestamptz
);
-- The sessions, with the columns of Supabase Auth that are used (its refresh tokens die with their session, and
-- their user_id is text, as in Supabase).
create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz,
  refreshed_at timestamp,
  not_after timestamptz,
  -- The browser and the IP address a session was opened from (export_my_data() gives them).
  user_agent text,
  ip inet
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_data jsonb not null default '{}',
  provider text not null,
  email text,
  last_sign_in_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz
);
create table auth.refresh_tokens (
  id bigserial primary key,
  token varchar(255) unique,
  user_id varchar(255),
  revoked boolean,
  session_id uuid references auth.sessions (id) on delete cascade
);

create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role, supabase_auth_admin;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
