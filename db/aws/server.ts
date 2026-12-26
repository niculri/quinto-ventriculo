// What belongs to the whole server and not to a database: the two databases and the roles that the API and the nightly copy enter with.
import type { AwsDatabase, MigrationClient } from './migrate';

const DATABASES: Record<AwsDatabase, string> = { content: 'qv_content', users: 'qv_users' };
export const databaseName = (name: AwsDatabase) => DATABASES[name];

/** The alphabetical order of the lists is ICU's, as in Supabase: with the server's own, accents sort differently. */
const create = (name: string) =>
  `create database ${name} template template0 encoding 'UTF8' locale 'en_US.UTF-8' locale_provider icu icu_locale 'en-US'`;

/**
 * Creates the databases that are missing, from another one (`postgres`). `isEmpty` says whether one has no tables: Aurora
 * is born with an empty qv_content in the server's own order, and only an empty one is made again.
 */
export async function ensureDatabases(
  server: MigrationClient,
  isEmpty: (name: string) => Promise<boolean>,
): Promise<string[]> {
  const { rows } = await server.query(
    'select datname, datlocprovider::text as provider from pg_database',
  );
  const existing = rows as { datname: string; provider: string }[];
  const made: string[] = [];
  for (const name of Object.values(DATABASES)) {
    const found = existing.find((r) => r.datname === name);
    if (found?.provider === 'i') continue;
    if (found) {
      if (!(await isEmpty(name))) throw new Error(`${name} has data and is not in ICU's order`);
      await server.exec(`drop database ${name}`);
    }
    await server.exec(create(name));
    await server.exec(`alter database ${name} set search_path to "$user", public, extensions`);
    made.push(name);
  }
  return made;
}

/**
 * The API's role: it owns nothing, sees nothing by itself and becomes one of the three roles in each transaction. It has
 * no password: AWS gives it a token of 15 minutes (`rds_iam`).
 */
export const API_ROLE = `
do $$
begin
  if not exists (select from pg_roles where rolname = 'qv_api') then
    create role qv_api login noinherit;
  end if;
  grant anon, authenticated, service_role to qv_api;
  if exists (select from pg_roles where rolname = 'rds_iam') then
    grant rds_iam to qv_api;
  end if;
end $$;
alter role qv_api set statement_timeout = '8s';
alter role qv_api set lock_timeout = '8s';
alter role qv_api set idle_in_transaction_session_timeout = '15s';
`;

/**
 * The nightly copy's role, before the migrations: it reads every table (those with RLS, by a policy of its own), writes
 * none, and restores the copy in a database of its own to test it.
 */
export const BACKUP_ROLE = `
do $$
declare
  other text;
begin
  if not exists (select from pg_roles where rolname = 'qv_backup') then
    create role qv_backup login createdb;
  end if;
  -- Nothing else: whatever it was given by hand or before goes.
  for other in
    select r.rolname from pg_auth_members m join pg_roles r on r.oid = m.roleid
     where m.member = 'qv_backup'::regrole and r.rolname not in ('pg_read_all_data', 'rds_iam')
  loop
    execute format('revoke %I from qv_backup', other);
  end loop;
  grant pg_read_all_data to qv_backup;
  if exists (select from pg_roles where rolname = 'rds_iam') then
    grant rds_iam to qv_backup;
  end if;
end $$;
`;

/** After the migrations: service_role reads and writes every table with RLS, and the nightly copy reads it, the new ones too. */
export const SERVICE_POLICIES = `
do $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p') and c.relrowsecurity and n.nspname in ('public', 'draft', 'publishing')
       and not exists (select from pg_policy p where p.polrelid = c.oid and p.polname = 'service_role_all')
  loop
    execute format('create policy service_role_all on %I.%I to service_role using (true) with check (true)',
      t.nspname, t.relname);
  end loop;
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p') and c.relrowsecurity
       and not exists (select from pg_policy p where p.polrelid = c.oid and p.polname = 'backup_reads')
  loop
    execute format('create policy backup_reads on %I.%I for select to qv_backup using (true)', t.nspname, t.relname);
  end loop;
end $$;
`;

/** Before a migration: Supabase's own (`rebuild_draft()`) stop at a table of public that has policies. */
export const DROP_SERVICE_POLICIES = `
do $$
declare
  p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies where policyname in ('service_role_all', 'backup_reads') loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;
`;
