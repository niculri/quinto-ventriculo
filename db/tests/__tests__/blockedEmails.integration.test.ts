// The block list of the users database: a blocked account never enters, open site or invited, and the panel blocks
// and unblocks through an administrator with an open session, never an administrator.
import type { PGlite } from '@electric-sql/pglite';
import { ACCOUNT_REFUSED_CODE } from '@qv/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { OWNER_EMAIL, asUser, createDatabase } from '../pglite';
import { callAs, signIn } from '../helpers/users';
import type { Claims } from '../helpers/users';

let db: PGlite;
const OWNER = { sub: '00000000-0000-4000-8000-0000000000e1', email: OWNER_EMAIL };
const ANA = { sub: '00000000-0000-4000-8000-0000000000e2', email: 'ana.perez@ug.uchile.cl' };
const LUIS = { sub: '00000000-0000-4000-8000-0000000000e3', email: 'luis.soto@ug.uchile.cl' };

let owner: Claims;
let ana: Claims;

const call = <T = Record<string, unknown>>(c: Claims | null, sql: string, args: unknown[] = []) =>
  callAs<T>(db, c, sql, args);
const block = (c: Claims | null, p: unknown) =>
  call(c, 'select public.admin_block_emails($1::jsonb) as r', [JSON.stringify(p)]);
const unblock = (c: Claims | null, p: unknown) =>
  call(c, 'select public.admin_unblock_emails($1::jsonb) as r', [JSON.stringify(p)]);
const report = () => call(owner, 'select public.admin_access_report() as r');
const hook = async (email: string) =>
  (
    await db.query<{ r: { error?: { message: string } } }>(
      'select public.hook_before_user_created($1) as r',
      [{ user: { email } }],
    )
  ).rows[0]!.r;
const status = (c: Claims) => call<string>(c, 'select public.access_status() as r');
const sessions = async (sub: string) =>
  (await db.query(`select 1 from auth.sessions where user_id = $1`, [sub])).rows.length;

beforeEach(async () => {
  db = await createDatabase('users');
  for (const u of [OWNER, ANA, LUIS]) {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u.sub, u.email]);
  }
  await db.query(`insert into public.invited_emails (email, list) values ($1, 'Curso')`, [
    ANA.email,
  ]);
  owner = await signIn(db, OWNER);
  ana = await signIn(db, ANA);
});

describe('blocking', () => {
  it('keeps an invited account out, also with the site open, and closes its sessions', async () => {
    expect(await status(ana)).toBe('allowed');
    const prefs = JSON.stringify({ fourButtons: true });
    await call(ana, 'select public.save_study_preferences($1::jsonb) as r', [prefs]);
    const r = await block(owner, { emails: [` ${ANA.email.toUpperCase()} `], reason: '  Spam  ' });
    expect(r).toEqual({
      blocked: [ANA.email],
      already: [],
      rejected: [],
      kept_admins: [],
      sessions_closed: 1,
    });
    expect(await sessions(ANA.sub)).toBe(0);
    const again = await signIn(db, ANA);
    expect(await status(again)).toBe('not_invited');
    await db.query('update public.access_settings set open_to_domain = $1', [true]);
    expect(await status(again)).toBe('not_invited');
    expect(await call(again, 'select public.is_allowed_user() as r')).toBe(false);
    // Nothing of their own to read or write, though it is still there for when they are unblocked.
    const mine = await asUser(db, again, (tx) =>
      tx.query('select * from public.study_preferences'),
    );
    expect(mine.rows).toEqual([]);
    await expect(
      call(again, 'select public.save_study_preferences($1::jsonb) as r', [prefs]),
    ).rejects.toThrow(/not_allowed/);
    expect((await db.query('select 1 from public.study_preferences')).rows).toHaveLength(1);
    const refused = await hook(ANA.email);
    expect(refused.error?.message).toContain(ACCOUNT_REFUSED_CODE);
    expect(await hook(LUIS.email)).toEqual({});
    const row = (
      await db.query(`select reason, blocked_by from public.blocked_emails where email = $1`, [
        ANA.email,
      ])
    ).rows[0];
    expect(row).toEqual({ reason: 'Spam', blocked_by: OWNER_EMAIL });
  });

  it('says what was blocked before, what was refused and why, never blocks an administrator nor names one', async () => {
    await block(owner, { emails: [ANA.email] });
    const r = await block(owner, {
      emails: [
        ANA.email,
        LUIS.email,
        LUIS.email,
        '',
        'a@gmail.com',
        'ñandú@ug.uchile.cl',
        OWNER_EMAIL,
        7,
      ],
    });
    expect(r).toEqual({
      blocked: [LUIS.email],
      already: [ANA.email],
      rejected: [
        { email: LUIS.email, reason: 'repeated' },
        { email: '', reason: 'empty' },
        { email: 'a@gmail.com', reason: 'domain' },
        { email: 'ñandú@ug.uchile.cl', reason: 'invalid' },
        { email: '7', reason: 'invalid' },
      ],
      kept_admins: [OWNER_EMAIL],
      sessions_closed: 0,
    });
    expect(await call(owner, 'select public.is_admin() as r')).toBe(true);
    await expect(
      call(owner, 'select public.admin_set_admin($1::jsonb) as r', [
        JSON.stringify({ email: ANA.email, admin: true }),
      ]),
    ).rejects.toThrow(/account_blocked/);
    expect(
      (await db.query('select 1 from public.admin_emails where email = $1', [ANA.email])).rows,
    ).toEqual([]);
  });

  it('refuses what is not its shape and its limits', async () => {
    const many = Array.from({ length: 501 }, (_, i) => `p${i}@ug.uchile.cl`);
    await expect(block(owner, [])).rejects.toThrow(/expected/);
    await expect(block(owner, { emails: 'x' })).rejects.toThrow(/expected/);
    await expect(block(owner, { emails: many })).rejects.toThrow(/at most 500/);
    await expect(block(owner, { emails: [LUIS.email], reason: 'r'.repeat(201) })).rejects.toThrow(
      /"reason" has at most/,
    );
    await expect(unblock(owner, [])).rejects.toThrow(/expected/);
    await expect(unblock(owner, { emails: many })).rejects.toThrow(/at most 500/);
    await expect(db.query(`select public.block_emails('{"emails": []}'::jsonb)`)).rejects.toThrow(
      /"by" is required/,
    );
    await expect(
      db.query(`select public.unblock_emails('{"emails": null}'::jsonb)`),
    ).rejects.toThrow(/expected/);
  });

  it('only an administrator with an open session blocks or unblocks, and anon cannot even call it', async () => {
    await expect(block(ana, { emails: [LUIS.email] })).rejects.toThrow(/admin_only/);
    await expect(unblock(ana, { emails: [LUIS.email] })).rejects.toThrow(/admin_only/);
    await db.query(`delete from auth.sessions where user_id = $1`, [OWNER.sub]);
    await expect(block(owner, { emails: [LUIS.email] })).rejects.toThrow(/session_closed/);
    await expect(block(null, { emails: [LUIS.email] })).rejects.toThrow(/permission denied/);
    for (const sql of [
      'select * from public.blocked_emails',
      `insert into public.blocked_emails (email, blocked_by) values ('x@ug.uchile.cl', 'x')`,
      `select public.block_emails('{"emails": [], "by": "x"}'::jsonb)`,
      `select public.unblock_emails('{"emails": []}'::jsonb)`,
    ]) {
      await expect(asUser(db, ana, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
    expect((await db.query('select 1 from public.blocked_emails')).rows).toEqual([]);
  });
});

describe('unblocking and the report', () => {
  it('gives back the access it had, and the report lists the blocked apart', async () => {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [
      '00000000-0000-4000-8000-0000000000e4',
      'sin.invitacion@ug.uchile.cl',
    ]);
    await block(owner, { emails: [ANA.email, LUIS.email, 'nueva@ug.uchile.cl'], reason: 'Prueba' });
    const r = await report();
    expect(r.blocked).toEqual([
      expect.objectContaining({
        email: ANA.email,
        reason: 'Prueba',
        blocked_by: OWNER_EMAIL,
        has_account: true,
      }),
      expect.objectContaining({ email: LUIS.email, has_account: true }),
      expect.objectContaining({ email: 'nueva@ug.uchile.cl', has_account: false }),
    ]);
    expect(r.accounts_without_invite).toEqual([
      expect.objectContaining({ email: 'sin.invitacion@ug.uchile.cl' }),
    ]);
    expect(await unblock(owner, { emails: [ANA.email, ' NADIE@ug.uchile.cl ', 3] })).toEqual({
      unblocked: [ANA.email],
      not_blocked: ['nadie@ug.uchile.cl'],
    });
    expect(await status(await signIn(db, ANA))).toBe('allowed');
  });

  it('the download of a blocked person brings their row', async () => {
    await block(owner, { emails: [ANA.email] });
    const again = await signIn(db, ANA);
    const data = await call<{ tables: { blocked_emails: { email: string }[] } }>(
      again,
      'select public.export_my_data() as r',
    );
    expect(data.tables.blocked_emails.map((b) => b.email)).toEqual([ANA.email]);
  });
});
