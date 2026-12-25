// Tests the «Acceso» and release calls as the web makes them: function names, their arguments, the page's names for
// the answers and the refusals in Spanish.
import { describe, expect, it } from 'vitest';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer } from '../../../../../test/studentData';
import { AccessError, remoteAdminRepository } from '..';
import type { AdminRepository } from '..';

function repoAnswering(answer: (name: string) => DataAnswer) {
  const { client, requests } = answeredClient((r) => answer(r.name));
  const asked = () => requests.map((r) => [r.name, r.args]);
  return { repo: remoteAdminRepository(client), asked, last: () => asked().at(-1) };
}
const giving = (body: unknown) => repoAnswering(() => ({ body }));
const refusing = (code: string, message: string) => repoAnswering(() => refusal(code, message));
const unreachable = () =>
  repoAnswering(() => {
    throw new TypeError('Failed to fetch');
  });

describe('remoteAdminRepository: «Acceso»', () => {
  it('reads admin_access_report() and gives it the page’s names', async () => {
    const { repo, asked } = giving({
      open_to_domain: false,
      lists: [{ list: 'Curso de prueba', invited: 2, with_account: 1 }],
      invited: [
        {
          email: 'ana.perez@ug.uchile.cl',
          list: 'Curso de prueba',
          note: 'Primera tanda',
          invited_by: 'dueno@ug.uchile.cl',
          invited_at: '2026-11-01T12:00:00.123456+00:00',
          admin: false,
          has_account: true,
          last_sign_in_at: '2026-11-07T15:30:00+00:00',
        },
      ],
      accounts_without_invite: [
        {
          email: 'perdida@ug.uchile.cl',
          created_at: '2026-11-02T10:00:00+00:00',
          last_sign_in_at: null,
        },
      ],
    });
    const r = await repo.accessReport();
    expect(asked()).toEqual([['admin_access_report', {}]]);
    expect(r).toEqual({
      openToDomain: false,
      lists: [{ list: 'Curso de prueba', invited: 2, withAccount: 1 }],
      invited: [
        {
          email: 'ana.perez@ug.uchile.cl',
          list: 'Curso de prueba',
          note: 'Primera tanda',
          invitedBy: 'dueno@ug.uchile.cl',
          invitedAt: '2026-11-01T12:00:00.123456+00:00',
          admin: false,
          hasAccount: true,
          lastSeenAt: '2026-11-07T15:30:00+00:00',
        },
      ],
      accountsWithoutInvite: [
        {
          email: 'perdida@ug.uchile.cl',
          createdAt: '2026-11-02T10:00:00+00:00',
          lastSeenAt: null,
        },
      ],
      // Without the site owner or the block list in the answer: no site owner, and nobody blocked.
      blocked: [],
      owner: null,
      youAreOwner: false,
    });
  });

  it('the blocked, with the page’s names', async () => {
    const { repo } = giving({
      open_to_domain: true,
      lists: [],
      invited: [],
      accounts_without_invite: [],
      blocked: [
        {
          email: 'bloqueada@ug.uchile.cl',
          reason: null,
          blocked_by: 'dueno@ug.uchile.cl',
          blocked_at: '2026-11-28T12:00:00+00:00',
          has_account: true,
        },
      ],
    });
    expect((await repo.accessReport()).blocked).toEqual([
      {
        email: 'bloqueada@ug.uchile.cl',
        reason: null,
        blockedBy: 'dueno@ug.uchile.cl',
        blockedAt: '2026-11-28T12:00:00+00:00',
        hasAccount: true,
      },
    ]);
  });

  it('blocking and unblocking: what came back, and a reason too long in the page’s words', async () => {
    const { repo, last } = repoAnswering((name) =>
      name === 'admin_unblock_emails'
        ? { body: { unblocked: ['a@ug.uchile.cl'], not_blocked: [] } }
        : refusal('22023', 'block_emails: "reason" has at most 200 characters'),
    );
    await expect(repo.block({ emails: ['a@ug.uchile.cl'], reason: 'r' })).rejects.toThrow(
      'El motivo tiene a lo más 200 letras.',
    );
    expect(last()).toEqual([
      'admin_block_emails',
      { p: { emails: ['a@ug.uchile.cl'], reason: 'r' } },
    ]);
    expect(await repo.unblock(['a@ug.uchile.cl'])).toEqual({
      unblocked: ['a@ug.uchile.cl'],
      notBlocked: [],
    });
  });

  it('blocks without a reason, with what came back', async () => {
    const { repo, last } = giving({
      blocked: ['a@ug.uchile.cl'],
      already: [],
      rejected: [],
      kept_admins: ['dueno@ug.uchile.cl'],
      sessions_closed: 1,
    });
    expect(await repo.block({ emails: ['a@ug.uchile.cl'], reason: null })).toEqual({
      blocked: ['a@ug.uchile.cl'],
      already: [],
      rejected: [],
      keptAdmins: ['dueno@ug.uchile.cl'],
      sessionsClosed: 1,
    });
    expect(last()).toEqual(['admin_block_emails', { p: { emails: ['a@ug.uchile.cl'] } }]);
    await expect(refusing('42501', 'admin_only').repo.unblock(['a'])).rejects.toThrow(
      'Solo para administradores.',
    );
  });

  it('the last use is the last renewal of a session when the database gives it', async () => {
    const { repo } = giving({
      open_to_domain: false,
      lists: [],
      invited: [
        {
          email: 'ana.perez@ug.uchile.cl',
          list: 'Curso de prueba',
          note: null,
          invited_by: null,
          invited_at: '2026-11-01T12:00:00+00:00',
          admin: false,
          has_account: true,
          last_sign_in_at: '2026-11-08T12:00:00+00:00',
          last_seen_at: '2026-11-22T09:15:00+00:00',
        },
      ],
      accounts_without_invite: [
        {
          email: 'perdida@ug.uchile.cl',
          created_at: '2026-11-02T10:00:00+00:00',
          last_sign_in_at: '2026-11-02T10:00:00+00:00',
          last_seen_at: '2026-11-20T18:00:00+00:00',
        },
      ],
    });
    const r = await repo.accessReport();
    expect(r.invited.map((i) => i.lastSeenAt)).toEqual(['2026-11-22T09:15:00+00:00']);
    expect(r.accountsWithoutInvite.map((a) => a.lastSeenAt)).toEqual(['2026-11-20T18:00:00+00:00']);
  });

  it('the report says who the site owner is and whether it is who looks', async () => {
    const { repo } = giving({
      open_to_domain: false,
      lists: [],
      invited: [],
      accounts_without_invite: [],
      owner: 'dueno@ug.uchile.cl',
      you_are_owner: true,
    });
    expect(await repo.accessReport()).toMatchObject({
      owner: 'dueno@ug.uchile.cl',
      youAreOwner: true,
    });
  });

  it('names or removes an administrator with { p: { email, admin } }, and says each refusal', async () => {
    const email = 'ana.perez@ug.uchile.cl';
    const { repo, last } = giving({ email, admin: true, changed: true });
    expect(await repo.setAdmin({ email, admin: true })).toEqual({
      email,
      admin: true,
      changed: true,
    });
    expect(last()).toEqual(['admin_set_admin', { p: { email, admin: true } }]);
    await repo.setAdmin({ email, admin: false });
    expect(last()).toEqual(['admin_set_admin', { p: { email, admin: false } }]);
    const cases: [string, string, string][] = [
      ['42501', 'owner_only', 'Solo el dueño del sitio nombra o quita administradores.'],
      ['42501', 'owner_stays', 'Al dueño del sitio no se le quita.'],
      // Not «Esa lista ya no existe» (P0002 too).
      ['P0002', 'not_invited', 'Primero tiene que estar invitado. Recarga la página.'],
      ['P0002', 'account_blocked', 'Esa cuenta está bloqueada: primero hay que desbloquearla.'],
      ['42501', 'admin_only', 'Solo para administradores.'],
      ['28000', 'session_closed', 'Tu sesión se cerró. Sal y vuelve a entrar.'],
    ];
    for (const [code, message, said] of cases) {
      const r = refusing(code, message).repo;
      await expect(r.setAdmin({ email, admin: true })).rejects.toThrow(said);
    }
  });

  it('invites with { p: { emails, list, note } } and never sends who invites (the database takes it from the token)', async () => {
    const { repo, last } = giving({
      added: 1,
      already: 1,
      rejected: [{ email: 'otro@gmail.com', reason: 'domain' }],
      added_emails: ['nueva@ug.uchile.cl'],
      already_emails: ['ana.perez@ug.uchile.cl'],
    });
    expect(
      await repo.invite({
        emails: ['nueva@ug.uchile.cl', 'ana.perez@ug.uchile.cl', 'otro@gmail.com'],
        list: 'Medicina 2027',
        note: null,
      }),
    ).toEqual({
      added: ['nueva@ug.uchile.cl'],
      already: ['ana.perez@ug.uchile.cl'],
      rejected: [{ email: 'otro@gmail.com', reason: 'domain' }],
    });
    expect(last()).toEqual([
      'admin_invite_emails',
      {
        p: {
          emails: ['nueva@ug.uchile.cl', 'ana.perez@ug.uchile.cl', 'otro@gmail.com'],
          list: 'Medicina 2027',
        },
      },
    ]);
    await repo.invite({ emails: ['x@ug.uchile.cl'], list: 'Equipo', note: 'Ayudante' });
    expect(last()).toEqual([
      'admin_invite_emails',
      { p: { emails: ['x@ug.uchile.cl'], list: 'Equipo', note: 'Ayudante' } },
    ]);
  });

  it('removes a person or a list, with only that key (never include_admins)', async () => {
    const { repo, last } = giving({
      removed: ['ayudante@ug.uchile.cl'],
      not_invited: [],
      kept_admins: ['dueno@ug.uchile.cl'],
      sessions_closed: 2,
      open_to_domain: false,
    });
    expect(await repo.removeInvites({ list: 'Equipo' })).toEqual({
      removed: ['ayudante@ug.uchile.cl'],
      notInvited: [],
      keptAdmins: ['dueno@ug.uchile.cl'],
      sessionsClosed: 2,
      openToDomain: false,
    });
    expect(last()).toEqual(['admin_remove_invites', { p: { list: 'Equipo' } }]);
    await repo.removeInvites({ emails: ['ayudante@ug.uchile.cl'] });
    expect(last()).toEqual(['admin_remove_invites', { p: { emails: ['ayudante@ug.uchile.cl'] } }]);
  });

  it('moves with { p: { moves } } and gives the page’s names', async () => {
    const { repo, last } = giving({
      moved: [{ email: 'a@ug.uchile.cl', from: 'Curso', to: 'Equipo' }],
      already: ['b@ug.uchile.cl'],
      not_invited: [],
    });
    const moves = [
      { email: 'a@ug.uchile.cl', list: 'Equipo' },
      { email: 'b@ug.uchile.cl', list: 'Equipo' },
    ];
    expect(await repo.moveInvites(moves)).toEqual({
      moved: [{ email: 'a@ug.uchile.cl', from: 'Curso', to: 'Equipo' }],
      already: ['b@ug.uchile.cl'],
      notInvited: [],
    });
    expect(last()).toEqual(['admin_move_invites', { p: { moves } }]);
    await expect(refusing('42501', 'admin_only').repo.moveInvites(moves)).rejects.toThrow(
      'Solo para administradores.',
    );
  });

  it('says each refusal of the database in Spanish', async () => {
    const cases: [AdminRepository, string][] = [
      [refusing('28000', 'session_closed').repo, 'Tu sesión se cerró. Sal y vuelve a entrar.'],
      [refusing('42501', 'admin_only').repo, 'Solo para administradores.'],
      [
        refusing('P0002', 'remove_invites: there is no list named «Equipo»').repo,
        'Esa lista ya no existe. Recarga la página.',
      ],
      [
        refusing('22023', 'invite_emails: at most 500 emails per call').repo,
        'A lo más 500 correos por vez.',
      ],
      [
        refusing('22023', 'invite_emails: "list" is required (1 to 60 characters)').repo,
        'El nombre de la lista tiene que tener entre 1 y 60 letras.',
      ],
      [
        refusing('22023', 'invite_emails: "note" has at most 200 characters').repo,
        'La nota tiene a lo más 200 letras.',
      ],
      // A shape the panel never sends: not a word about the list's name.
      [
        refusing('22023', 'admin_invite_emails: expected { "emails": [...], "list": "…" }').repo,
        'No se pudo. Revisa tu conexión e intenta de nuevo.',
      ],
      [unreachable().repo, 'No se pudo. Revisa tu conexión e intenta de nuevo.'],
    ];
    for (const [repo, said] of cases) {
      const e = await repo
        .invite({ emails: ['x@ug.uchile.cl'], list: 'L', note: null })
        .catch((x: unknown) => x);
      expect(e).toBeInstanceOf(AccessError);
      expect((e as Error).message).toBe(said);
    }
    for (const call of [
      (r: AdminRepository) => r.accessReport(),
      (r: AdminRepository) => r.removeInvites({ list: 'L' }),
    ]) {
      await expect(call(refusing('42501', 'admin_only').repo)).rejects.toThrow(
        'Solo para administradores.',
      );
    }
  });
});

describe('remoteAdminRepository: the impact of a release', () => {
  it('asks admin_deck_impact() and gives the page’s names', async () => {
    const { repo, asked } = giving([
      { deck_id: '7', students_seen: 3, cards_seen: 40, students_active: 2 },
    ]);
    expect(await repo.deckImpact(['7'])).toEqual([
      { deckId: '7', studentsSeen: 3, cardsSeen: 40, studentsActive: 2 },
    ]);
    expect(asked()).toEqual([['admin_deck_impact', { deck_ids: ['7'] }]]);
  });

  it('asks admin_studied_notes() and gives their guids', async () => {
    const { repo, asked } = giving([{ note_guid: 'g1' }]);
    expect(await repo.studiedNotes(['g1', 'g2'])).toEqual(['g1']);
    expect(asked()).toEqual([['admin_studied_notes', { note_guids: ['g1', 'g2'] }]]);
  });

  it('asks admin_account_labels() and gives who each one is', async () => {
    const { repo, asked } = giving([{ id: 'a', email: 'ana@ug.uchile.cl', name: null }]);
    expect(await repo.accountLabels(['a'])).toEqual([
      { id: 'a', email: 'ana@ug.uchile.cl', name: null },
    ]);
    expect(asked()).toEqual([['admin_account_labels', { ids: ['a'] }]]);
  });

  it('asks is_admin() whether one is an administrator', async () => {
    const { repo, asked } = giving(true);
    expect(await repo.isAdmin()).toBe(true);
    expect(asked()).toEqual([['is_admin', {}]]);
  });

  it('a refusal is thrown as the database gave it, also when asking whether one is an administrator', async () => {
    const { repo } = refusing('42501', 'admin_only');
    for (const call of [
      () => repo.deckImpact(['1']),
      () => repo.studiedNotes(['1']),
      () => repo.accountLabels(['1']),
      () => repo.isAdmin(),
    ]) {
      await expect(call()).rejects.toMatchObject({
        name: 'DatabaseError',
        code: '42501',
        message: 'admin_only',
      });
    }
  });
});
