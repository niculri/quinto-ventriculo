// The whole run against a real Postgres 17 (QV_POSTGRES, a superuser's URL): its owner is not a superuser, as in Aurora.
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copyDatabase } from '../copy';
import { run } from '../run';
import { BACKUP_ROLE, DROP_SERVICE_POLICIES } from '../server';

const SERVER = process.env.QV_POSTGRES;
const ROOT = join(import.meta.dirname, '..', '..');
const OWNER = { user: 'qv_test_owner', password: 'only-for-the-tests' };
const ANA = '00000000-0000-4000-8000-00000000000a';
const EVA = '00000000-0000-4000-8000-00000000000e';

const at = (database: string, user?: string): pg.ClientConfig => {
  const url = new URL(SERVER!);
  url.pathname = `/${database}`;
  if (user) Object.assign(url, { username: user, password: OWNER.password });
  return { connectionString: url.href };
};

async function inside<T>(config: pg.ClientConfig, work: (db: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client(config);
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

describe.skipIf(!SERVER)('run', () => {
  let first: Awaited<ReturnType<typeof run>>;
  const owner = () => {
    const url = new URL(SERVER!);
    return { ...OWNER, host: url.searchParams.get('host') ?? url.hostname, port: Number(url.port) };
  };

  beforeAll(async () => {
    await inside(at('postgres'), async (db) => {
      await db.query(
        `create role ${OWNER.user} login createdb createrole password '${OWNER.password}'`,
      );
      // As Aurora's owner can.
      await db.query(`grant pg_read_all_data to ${OWNER.user} with admin option`);
      await db.query(`grant set on parameter session_replication_role to ${OWNER.user}`);
    });
    // Aurora is born with this database, empty and in the server's own order.
    await inside(at('postgres', OWNER.user), (db) => db.query('create database qv_content'));
    first = await run({ owner: owner(), root: ROOT });
    await inside(at('postgres'), (db) =>
      db.query(`alter role qv_api password '${OWNER.password}'`),
    );
    await inside(at('qv_users', OWNER.user), async (db) => {
      const emails = ['ana@ug.uchile.cl', 'eva@ug.uchile.cl'];
      await db.query(
        'insert into public.invited_emails (email, list) select unnest($1::text[]), $2',
        [emails, 'Prueba'],
      );
      await db.query(
        'insert into auth.users (id, email) select * from unnest($1::uuid[], $2::text[])',
        [[ANA, EVA], emails],
      );
    });
  });

  afterAll(() =>
    inside(at('postgres'), async (db) => {
      await db.query('drop database if exists qv_content');
      await db.query('drop database if exists qv_copy');
      await db.query('drop database if exists qv_from_content');
      await db.query('drop database if exists qv_copy_content');
      await db.query('drop database if exists qv_users');
      await db.query(
        'drop owned by qv_test_owner; drop role if exists qv_api, qv_backup, anon, authenticated, service_role, supabase_auth_admin, qv_test_owner',
      );
    }),
  );

  it('makes both databases, and nothing the second time', async () => {
    expect(first.made).toEqual(['qv_content', 'qv_users']);
    expect(first.applied.users!.length).toBeGreaterThan(50);
    const again = await run({ owner: owner(), root: ROOT });
    expect(again).toEqual({ made: [], applied: { content: [], users: [] } });
  });

  it('leaves the content ready for the next migration and the server able to write', async () => {
    await inside(at('qv_content', OWNER.user), async (db) => {
      await db.query('begin');
      await db.query(DROP_SERVICE_POLICIES);
      // What is published by pieces has changed only `public`: the draft, which nobody uses here, is behind until then.
      await db.query('select public.rebuild_draft()');
      expect((await db.query('select * from public.draft_drift()')).rows).toEqual([]);
      await db.query('rollback');
    });
    await inside(at('qv_content', 'qv_api'), async (db) => {
      await db.query('begin; set local role service_role');
      await db.query(`insert into draft.semesters (number, name) values (1, 'Uno')`);
      const { rowCount } = await db.query('select * from draft.semesters');
      expect(rowCount).toBe(1);
      await db.query('rollback');
    });
  });

  it('sorts as Supabase: accents beside their letter', async () => {
    const { rows } = await inside(at('qv_content', OWNER.user), (db) =>
      db.query<{ w: string }>(`select w from unnest(array['Zona','Órbita','oído']) w order by w`),
    );
    expect(rows.map((r) => r.w)).toEqual(['oído', 'Órbita', 'Zona']);
  });

  const profilesAs = (role: string, claims: object) =>
    inside(at('qv_users', 'qv_api'), async (db) => {
      await db.query('begin');
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await db.query(`set local role ${role}`);
      const { rows } = await db.query<{ id: string }>('select id from public.profiles order by id');
      return rows.map((r) => r.id);
    });

  it('shows each student only what is theirs, and everything to the server', async () => {
    const ana = { sub: ANA, email: 'ana@ug.uchile.cl', role: 'authenticated' };
    expect(await profilesAs('authenticated', ana)).toEqual([ANA]);
    expect(await profilesAs('authenticated', { ...ana, email: 'otra@ug.uchile.cl' })).toEqual([]);
    expect(await profilesAs('service_role', {})).toEqual([ANA, EVA]);
  });

  it('lets the nightly copy read every table and write none that is not its own', async () => {
    await inside(at('postgres'), (db) =>
      db.query(`alter role qv_backup password '${OWNER.password}'`),
    );
    await inside(at('postgres', OWNER.user), async (db) => {
      await db.query('grant service_role to qv_backup');
      await db.query(BACKUP_ROLE);
    });
    for (const name of ['qv_content', 'qv_users']) {
      const hidden = await inside(at(name, 'qv_backup'), async (db) => {
        const { rows } = await db.query<{ hidden: string }>(
          `select c.oid::regclass::text as hidden from pg_class c
            where c.relkind = 'r' and c.relnamespace::regnamespace::text !~ '^(pg_|information_schema)'
              and (not has_table_privilege(c.oid, 'select') or c.relrowsecurity and not exists (
                select from pg_policy p where p.polrelid = c.oid and p.polname = 'backup_reads'))`,
        );
        return rows;
      });
      expect(hidden, name).toEqual([]);
    }
    await inside(at('qv_users', 'qv_backup'), async (db) => {
      expect((await db.query('select id from public.profiles')).rowCount).toBe(2);
      await expect(db.query('delete from auth.users')).rejects.toThrow('permission denied');
      await expect(db.query('update public.profiles set id = id')).rejects.toThrow(
        'permission denied',
      );
      await expect(db.query('delete from public.profiles')).rejects.toThrow('permission denied');
      await expect(db.query('set role service_role')).rejects.toThrow('permission denied');
      await expect(db.query('drop table public.profiles')).rejects.toThrow('must be owner');
    });
  });

  it('copies every row as it is, and nothing when something fails', async () => {
    await inside(at('postgres'), (db) =>
      db.query(`create database qv_copy template qv_users owner ${OWNER.user}`),
    );
    const between = (work: (from: pg.Client, to: pg.Client) => Promise<void>) =>
      inside(at('qv_users'), (from) => inside(at('qv_copy', OWNER.user), (to) => work(from, to)));
    await between(async (from, to) => {
      await to.query('delete from auth.users');
      expect(await copyDatabase('users', from, to)).toBeGreaterThan(5);
      const { rows } = await to.query('select id from public.profiles order by id');
      expect(rows).toEqual([{ id: ANA }, { id: EVA }]);
      await from.query('alter table public.profiles rename to profiles_away');
      await expect(copyDatabase('users', from, to)).rejects.toThrow('profiles');
      await from.query('alter table public.profiles_away rename to profiles');
      expect((await to.query('select id from public.profiles')).rowCount).toBe(2);
    });
  });

  it('keeps the decimals and does not note the copy as a change of the content', async () => {
    await inside(at('postgres'), async (db) => {
      // From a copy of its own: the other tests look at qv_content.
      for (const name of ['qv_from_content', 'qv_copy_content']) {
        await db.query(`create database ${name} template qv_content owner ${OWNER.user}`);
      }
      await db.query('alter database qv_from_content set extra_float_digits = 0');
    });
    await inside(at('qv_from_content'), async (from) => {
      await from.query('create table public.decimals (x float8)');
      await inside(at('qv_copy_content', OWNER.user), async (to) => {
        await expect(copyDatabase('content', from, to)).rejects.toThrow('public.decimals (x)');
      });
      await from.query('insert into public.decimals values (0.1::float8 + 0.2::float8)');
      await from.query(`insert into public.semesters (number, name) values (1, 'Uno')`);
      await from.query('delete from public.release_writes');
      await inside(at('qv_copy_content', OWNER.user), async (to) => {
        await to.query('create table public.decimals (x float8)');
        await to.query(`insert into publishing.parts (hash, body) values ('before', '{}')`);
        await to.query(`insert into publishing.withdrawn_images values ('photo', 'asked')`);
        await copyDatabase('content', from, to);
        expect((await to.query('select from publishing.parts')).rowCount).toBe(0);
        expect((await to.query('select from publishing.withdrawn_images')).rowCount).toBe(1);
        expect((await to.query('select x from public.decimals')).rows).toEqual([{ x: 0.1 + 0.2 }]);
        expect((await to.query('select * from public.release_writes')).rowCount).toBe(0);
        const { rows } = await to.query(`select tgname from pg_trigger where tgenabled = 'D'`);
        expect(rows).toEqual([]);
      });
    });
  });
});
