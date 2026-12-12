// Tests the «Acceso» calls to the users database as the web makes them: function names, the `p` argument, the
// page's names for the answers and the refusals in Spanish.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { describe, expect, it, vi } from 'vitest';
import { AccessError, supabaseAdminRepository } from '..';

type Rpc = (fn: string, args?: unknown) => Promise<{ data: unknown; error: unknown }>;

const clientWith = (rpc: Rpc) => {
  const spy = vi.fn(rpc);
  return { client: { rpc: spy } as unknown as SupabaseClient<Database>, spy };
};

const refused =
  (code: string, message: string): Rpc =>
  async () => ({
    data: null,
    error: { code, message, details: null, hint: null },
  });

describe('supabaseAdminRepository: «Acceso»', () => {
  it('reads admin_access_report() and gives it the page’s names', async () => {
    const { client, spy } = clientWith(async () => ({
      data: {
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
      },
      error: null,
    }));
    const r = await supabaseAdminRepository(client).accessReport();
    expect(spy).toHaveBeenCalledWith('admin_access_report');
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
      // A database without the site owner column or the block list: nobody is the site owner, and nobody blocked.
      blocked: [],
      owner: null,
      youAreOwner: false,
    });
  });

  it('the blocked, with the page’s names', async () => {
    const { client } = clientWith(async () => ({
      data: {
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
      },
      error: null,
    }));
    expect((await supabaseAdminRepository(client).accessReport()).blocked).toEqual([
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
    const { client, spy } = clientWith(async (fn) =>
      fn === 'admin_unblock_emails'
        ? { data: { unblocked: ['a@ug.uchile.cl'], not_blocked: [] }, error: null }
        : refused('22023', 'block_emails: "reason" has at most 200 characters')(fn),
    );
    const repo = supabaseAdminRepository(client);
    await expect(repo.block({ emails: ['a@ug.uchile.cl'], reason: 'r' })).rejects.toThrow(
      'El motivo tiene a lo más 200 letras.',
    );
    expect(spy).toHaveBeenLastCalledWith('admin_block_emails', {
      p: { emails: ['a@ug.uchile.cl'], reason: 'r' },
    });
    expect(await repo.unblock(['a@ug.uchile.cl'])).toEqual({
      unblocked: ['a@ug.uchile.cl'],
      notBlocked: [],
    });
  });

  it('the last use is the last renewal of a session when the database gives it', async () => {
    const { client } = clientWith(async () => ({
      data: {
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
      },
      error: null,
    }));
    const r = await supabaseAdminRepository(client).accessReport();
    expect(r.invited.map((i) => i.lastSeenAt)).toEqual(['2026-11-22T09:15:00+00:00']);
    expect(r.accountsWithoutInvite.map((a) => a.lastSeenAt)).toEqual(['2026-11-20T18:00:00+00:00']);
  });

  it('the report says who the site owner is and whether it is who looks', async () => {
    const { client } = clientWith(async () => ({
      data: {
        open_to_domain: false,
        lists: [],
        invited: [],
        accounts_without_invite: [],
        owner: 'dueno@ug.uchile.cl',
        you_are_owner: true,
      },
      error: null,
    }));
    expect(await supabaseAdminRepository(client).accessReport()).toMatchObject({
      owner: 'dueno@ug.uchile.cl',
      youAreOwner: true,
    });
  });

  it('names or removes an administrator with { p: { email, admin } }, and says each refusal', async () => {
    const { client, spy } = clientWith(async () => ({
      data: { email: 'ana.perez@ug.uchile.cl', admin: true, changed: true },
      error: null,
    }));
    const repo = supabaseAdminRepository(client);
    expect(await repo.setAdmin({ email: 'ana.perez@ug.uchile.cl', admin: true })).toEqual({
      email: 'ana.perez@ug.uchile.cl',
      admin: true,
      changed: true,
    });
    expect(spy).toHaveBeenLastCalledWith('admin_set_admin', {
      p: { email: 'ana.perez@ug.uchile.cl', admin: true },
    });
    await repo.setAdmin({ email: 'ana.perez@ug.uchile.cl', admin: false });
    expect(spy).toHaveBeenLastCalledWith('admin_set_admin', {
      p: { email: 'ana.perez@ug.uchile.cl', admin: false },
    });
    const cases: [Rpc, string][] = [
      [refused('42501', 'owner_only'), 'Solo el dueño del sitio nombra o quita administradores.'],
      [refused('42501', 'owner_stays'), 'Al dueño del sitio no se le quita.'],
      // Not «Esa lista ya no existe» (P0002 too).
      [refused('P0002', 'not_invited'), 'Primero tiene que estar invitado. Recarga la página.'],
      [
        refused('P0002', 'account_blocked'),
        'Esa cuenta está bloqueada: primero hay que desbloquearla.',
      ],
      [refused('42501', 'admin_only'), 'Solo para administradores.'],
      [refused('28000', 'session_closed'), 'Tu sesión se cerró. Sal y vuelve a entrar.'],
    ];
    for (const [rpc, said] of cases) {
      const r = supabaseAdminRepository(clientWith(rpc).client);
      await expect(r.setAdmin({ email: 'x@ug.uchile.cl', admin: true })).rejects.toThrow(said);
    }
  });

  it('invites with { p: { emails, list, note } } and never sends who invites (the database takes it from the token)', async () => {
    const { client, spy } = clientWith(async () => ({
      data: {
        added: 1,
        already: 1,
        rejected: [{ email: 'otro@gmail.com', reason: 'domain' }],
        added_emails: ['nueva@ug.uchile.cl'],
        already_emails: ['ana.perez@ug.uchile.cl'],
      },
      error: null,
    }));
    const repo = supabaseAdminRepository(client);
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
    expect(spy).toHaveBeenLastCalledWith('admin_invite_emails', {
      p: {
        emails: ['nueva@ug.uchile.cl', 'ana.perez@ug.uchile.cl', 'otro@gmail.com'],
        list: 'Medicina 2027',
      },
    });
    await repo.invite({ emails: ['x@ug.uchile.cl'], list: 'Equipo', note: 'Ayudante' });
    expect(spy).toHaveBeenLastCalledWith('admin_invite_emails', {
      p: { emails: ['x@ug.uchile.cl'], list: 'Equipo', note: 'Ayudante' },
    });
  });

  it('removes a person or a list, with only that key (never include_admins)', async () => {
    const { client, spy } = clientWith(async () => ({
      data: {
        removed: ['ayudante@ug.uchile.cl'],
        not_invited: [],
        kept_admins: ['dueno@ug.uchile.cl'],
        sessions_closed: 2,
        open_to_domain: false,
      },
      error: null,
    }));
    const repo = supabaseAdminRepository(client);
    expect(await repo.removeInvites({ list: 'Equipo' })).toEqual({
      removed: ['ayudante@ug.uchile.cl'],
      notInvited: [],
      keptAdmins: ['dueno@ug.uchile.cl'],
      sessionsClosed: 2,
      openToDomain: false,
    });
    expect(spy).toHaveBeenLastCalledWith('admin_remove_invites', { p: { list: 'Equipo' } });
    await repo.removeInvites({ emails: ['ayudante@ug.uchile.cl'] });
    expect(spy).toHaveBeenLastCalledWith('admin_remove_invites', {
      p: { emails: ['ayudante@ug.uchile.cl'] },
    });
  });

  it('moves with { p: { moves } } and gives the page’s names', async () => {
    const { client, spy } = clientWith(async () => ({
      data: {
        moved: [{ email: 'a@ug.uchile.cl', from: 'Curso', to: 'Equipo' }],
        already: ['b@ug.uchile.cl'],
        not_invited: [],
      },
      error: null,
    }));
    const moves = [
      { email: 'a@ug.uchile.cl', list: 'Equipo' },
      { email: 'b@ug.uchile.cl', list: 'Equipo' },
    ];
    expect(await supabaseAdminRepository(client).moveInvites(moves)).toEqual({
      moved: [{ email: 'a@ug.uchile.cl', from: 'Curso', to: 'Equipo' }],
      already: ['b@ug.uchile.cl'],
      notInvited: [],
    });
    expect(spy).toHaveBeenLastCalledWith('admin_move_invites', { p: { moves } });
    const refusing = supabaseAdminRepository(clientWith(refused('42501', 'admin_only')).client);
    await expect(refusing.moveInvites(moves)).rejects.toThrow('Solo para administradores.');
  });

  it('says each refusal of the database in Spanish', async () => {
    const cases: [Rpc, string][] = [
      [refused('28000', 'session_closed'), 'Tu sesión se cerró. Sal y vuelve a entrar.'],
      [refused('42501', 'admin_only'), 'Solo para administradores.'],
      [
        refused('P0002', 'remove_invites: there is no list named «Equipo»'),
        'Esa lista ya no existe. Recarga la página.',
      ],
      [
        refused('22023', 'invite_emails: at most 500 emails per call'),
        'A lo más 500 correos por vez.',
      ],
      [
        refused('22023', 'invite_emails: "list" is required (1 to 60 characters)'),
        'El nombre de la lista tiene que tener entre 1 y 60 letras.',
      ],
      [
        refused('22023', 'invite_emails: "note" has at most 200 characters'),
        'La nota tiene a lo más 200 letras.',
      ],
      // A shape the panel never sends: not a word about the list's name.
      [
        refused('22023', 'admin_invite_emails: expected { "emails": [...], "list": "…" }'),
        'No se pudo. Revisa tu conexión e intenta de nuevo.',
      ],
      [
        async () => ({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }),
        'No se pudo. Revisa tu conexión e intenta de nuevo.',
      ],
    ];
    for (const [rpc, said] of cases) {
      const repo = supabaseAdminRepository(clientWith(rpc).client);
      const e = await repo
        .invite({ emails: ['x@ug.uchile.cl'], list: 'L', note: null })
        .catch((x: unknown) => x);
      expect(e).toBeInstanceOf(AccessError);
      expect((e as Error).message).toBe(said);
    }
    for (const call of [
      (r: ReturnType<typeof supabaseAdminRepository>) => r.accessReport(),
      (r: ReturnType<typeof supabaseAdminRepository>) => r.removeInvites({ list: 'L' }),
    ]) {
      const repo = supabaseAdminRepository(clientWith(refused('42501', 'admin_only')).client);
      await expect(call(repo)).rejects.toThrow('Solo para administradores.');
    }
  });
});

describe('supabaseAdminRepository: the impact of a release', () => {
  it('asks admin_deck_impact() with a copy of the ids and gives the page’s names', async () => {
    const spy = vi.fn(async (_fn: string, _args?: unknown) => ({
      data: [{ deck_id: '7', students_seen: 3, cards_seen: 40, students_active: 2 }],
      error: null,
    }));
    const client = { rpc: spy } as unknown as SupabaseClient<Database>;
    const ids = ['7'];
    expect(await supabaseAdminRepository(client).deckImpact(ids)).toEqual([
      { deckId: '7', studentsSeen: 3, cardsSeen: 40, studentsActive: 2 },
    ]);
    expect(spy).toHaveBeenCalledWith('admin_deck_impact', { deck_ids: ['7'] });
    expect((spy.mock.calls[0]![1] as { deck_ids: string[] }).deck_ids).not.toBe(ids);
  });

  it('asks admin_studied_notes() with a copy of the notes and gives their guids', async () => {
    const spy = vi.fn(async (_fn: string, _args?: unknown) => ({
      data: [{ note_guid: 'g1' }],
      error: null,
    }));
    const client = { rpc: spy } as unknown as SupabaseClient<Database>;
    const guids = ['g1', 'g2'];
    expect(await supabaseAdminRepository(client).studiedNotes(guids)).toEqual(['g1']);
    expect(spy).toHaveBeenCalledWith('admin_studied_notes', { note_guids: ['g1', 'g2'] });
    expect((spy.mock.calls[0]![1] as { note_guids: string[] }).note_guids).not.toBe(guids);
  });

  it('asks admin_account_labels() with a copy of the ids and gives who each one is', async () => {
    const spy = vi.fn(async (_fn: string, _args?: unknown) => ({
      data: [{ id: 'a', email: 'ana@ug.uchile.cl', name: null }],
      error: null,
    }));
    const client = { rpc: spy } as unknown as SupabaseClient<Database>;
    const ids = ['a'];
    expect(await supabaseAdminRepository(client).accountLabels(ids)).toEqual([
      { id: 'a', email: 'ana@ug.uchile.cl', name: null },
    ]);
    expect(spy).toHaveBeenCalledWith('admin_account_labels', { ids: ['a'] });
    expect((spy.mock.calls[0]![1] as { ids: string[] }).ids).not.toBe(ids);
  });

  it('a refusal is thrown as the database gave it, also when asking whether one is an administrator', async () => {
    const error = { code: '42501', message: 'admin_only' };
    const rpc = async () => ({ data: null, error });
    const repo = supabaseAdminRepository({ rpc } as unknown as SupabaseClient<Database>);
    await expect(repo.deckImpact(['1'])).rejects.toBe(error);
    await expect(repo.studiedNotes(['1'])).rejects.toBe(error);
    await expect(repo.accountLabels(['1'])).rejects.toBe(error);
    await expect(repo.isAdmin()).rejects.toBe(error);
  });
});
