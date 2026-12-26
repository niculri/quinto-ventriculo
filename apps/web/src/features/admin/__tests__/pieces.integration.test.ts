// «Publicaciones» piece by piece: answering, publishing some or all, the history with its filters, and a piece with its
// versions, going back to one and taking it off the site.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type {
  PieceDetail,
  PieceEvent,
  PieceHistoryQuery,
  PieceVersion,
  WaitingPiece,
} from '@qv/schema/http';
import { ApiRequestError } from '../../../shared/lib/api';
import type { ApiClient } from '../../../shared/lib/api';
import { fakeApi } from '../../../test/fakes/api';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../api/repository';

const BC = 'biologia-celular';
const summary = { whole: false, added: 2, changed: 1, removed: 0, answers: 0 };
const waiting = (o: Partial<WaitingPiece>): WaitingPiece => ({
  ...{ id: 'deck:1', kind: 'deck', title: 'Agua', courseId: BC, assessmentId: `${BC}/certamen-2` },
  ...{ withdrawnAt: null, withdrawnReason: null, live: 1, version: 2, status: 'ready' },
  ...{ error: null, summary, warnings: [], uploadedBy: 'claude', questions: [] },
  uploadedAt: '2026-12-20T15:00:00+00:00',
  ...o,
});
const NOTE = waiting({ id: 'note:A', kind: 'note', title: 'Fluidos', live: null, version: 1 });

const open = (path: string, api: Partial<ApiClient>, byPieces = true) =>
  renderApp(path, { admin: localAdminRepository({ admin: true }), api: fakeApi(api), byPieces });
const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));

describe('what waits', () => {
  it('publishes the chosen ones together, telling the students', async () => {
    let pieces = [
      waiting({}),
      NOTE,
      waiting({
        id: 'course:otro',
        kind: 'course',
        title: 'Otro',
        courseId: 'otro',
        assessmentId: 'otro/certamen-9',
      }),
    ];
    const publishPieces = vi.fn(async (_: unknown) => {
      pieces = [];
      return { publication: 3 };
    });
    open('/admin/releases', { waitingPieces: async () => ({ pieces }), publishPieces });
    expect(await screen.findByRole('button', { name: 'Publicar las 3 listas' })).toBeEnabled();
    expect(await screen.findByRole('checkbox', { name: 'otro, certamen-9' })).toBeInTheDocument();
    const group = await screen.findByRole('checkbox', { name: 'Biología celular, Certamen 2' });
    await userEvent.click(group);
    expect(screen.getByRole('button', { name: 'Publicar las 2 elegidas' })).toBeEnabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Elegir Agua/ }));
    expect(group).not.toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Elegir Agua/ }));
    await click('Publicar las 2 elegidas');
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar 2 piezas juntas' });
    await userEvent.click(within(dialog).getByRole('switch', { name: /Avisar a los alumnos/ }));
    expect(within(dialog).getByRole('textbox', { name: 'Título' })).toHaveValue(
      'Nuevo material de Biología celular',
    );
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto' }), 'Con su mazo.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Publicadas 2 piezas')).toBeInTheDocument();
    expect(publishPieces).toHaveBeenCalledWith({
      items: [
        { id: 'deck:1', from: 1, to: 2 },
        { id: 'note:A', from: null, to: 1 },
      ],
      news: { title: 'Nuevo material de Biología celular', body: 'Con su mazo.' },
    });
    expect(await screen.findByText('No hay nada por publicar.')).toBeInTheDocument();
  });

  it('says why one was not published, by its title, and leaves the popup', async () => {
    const publishPieces = vi.fn(async (_: unknown): Promise<never> => {
      throw new ApiRequestError(409, 'publication_refused', 'No se publicó nada: note:A cambió.');
    });
    open('/admin/releases', { waitingPieces: async () => ({ pieces: [NOTE] }), publishPieces });
    await click(/^Publicar Fluidos/);
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar una pieza' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('«Fluidos» cambió.');
    expect(within(dialog).getByRole('button', { name: 'Publicar' })).toBeDisabled();
    expect(publishPieces).toHaveBeenCalledWith({ items: [{ id: 'note:A', from: null, to: 1 }] });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar la que queda' })).toBeEnabled();
  });

  it('publishes one alone and says which', async () => {
    let pieces = [NOTE];
    open('/admin/releases', {
      waitingPieces: async () => ({ pieces }),
      publishPieces: async () => {
        pieces = [];
        return { publication: 4 };
      },
    });
    await click(/^Publicar Fluidos/);
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar una pieza' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Publicado: Fluidos')).toBeInTheDocument();
  });

  it('asks whether a card is the same one, and shows what failed', async () => {
    const side = (code: string | null, back: string) => ({ code, front: '<p>¿Cuál?</p>', back });
    let asks = true;
    const answerPiece = vi.fn(async (_id: string, _v: number, _a: unknown) => {
      if (answerPiece.mock.calls.length === 1)
        throw new ApiRequestError(409, 'x', 'Ya se respondió.');
      asks = false;
      return { status: 'ready' as const };
    });
    const asked = waiting({
      status: 'needs_answer',
      questions: [{ key: 'z', before: side('T-1', 'uno'), after: side(null, 'dos') }],
    });
    const failed = waiting({
      id: 'deck:9',
      title: 'Rota',
      status: 'failed',
      error: 'Sin imágenes',
    });
    open('/admin/releases', {
      waitingPieces: async () => ({ pieces: asks ? [asked, failed] : [failed] }),
      answerPiece,
    });
    expect(await screen.findByText('Publicada · T-1')).toBeInTheDocument();
    expect(screen.queryByText('No hay nada por publicar.')).not.toBeInTheDocument();
    expect(screen.getByText('Sin imágenes')).toBeInTheDocument();
    await click('No, es otra');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya se respondió.');
    await click('Sí, es la misma');
    await waitFor(() =>
      expect(screen.queryByText('Necesita tu respuesta')).not.toBeInTheDocument(),
    );
    expect(answerPiece.mock.calls).toEqual([
      ['deck:1', 2, { key: 'z', answer: 'other' }],
      ['deck:1', 2, { key: 'z', answer: 'same' }],
    ]);
  });

  it('publishes a course that the catalog does not have yet, and warns of what to look at', async () => {
    const course = { kind: 'course' as const, courseId: 'nuevo', assessmentId: null };
    const pieces = [
      waiting({ ...course, id: 'course:nuevo', title: 'Nuevo', live: null, version: 1 }),
      waiting({ withdrawnReason: 'una figura', live: null }),
      waiting({ id: 'curriculum:malla', kind: 'curriculum', title: 'Malla', courseId: null }),
    ];
    open('/admin/releases', {
      catalog: async () => Promise.reject(new ApiRequestError(500, 'internal', 'Se cayó.')),
      waitingPieces: async () => ({ pieces }),
    });
    expect(await screen.findByRole('checkbox', { name: 'nuevo' })).toBeInTheDocument();
    expect(screen.getByText('Se retiró: una figura')).toBeInTheDocument();
    await click(/^Publicar Nuevo/);
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar una pieza' });
    expect(within(dialog).getByRole('textbox', { name: 'Título' })).toHaveValue(
      'Nuevo material de nuevo',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /^Elegir Malla/ }));
    await click('Publicar la elegida');
    expect(await screen.findByRole('textbox', { name: 'Título' })).toHaveValue('');
  });

  it('can be read again when it fails', async () => {
    let broken = true;
    open('/admin/releases', {
      waitingPieces: async () => {
        if (broken) throw new ApiRequestError(500, 'internal', 'Se cayó.');
        return { pieces: [] };
      },
    });
    expect(await screen.findByText('Se cayó.')).toBeInTheDocument();
    broken = false;
    await click('Reintentar');
    expect(await screen.findByText('No hay nada por publicar.')).toBeInTheDocument();
  });
});

const event = (o: Partial<PieceEvent>): PieceEvent => ({
  ...{
    at: '2026-12-20T15:00:00.5Z',
    action: 'publish',
    item: 'deck:1',
    kind: 'deck',
    title: 'Agua',
  },
  ...{ courseId: BC, assessmentId: `${BC}/certamen-2`, version: 2, from: 1, by: 'ana' },
  ...{ reason: null, publication: 1, summary },
  ...o,
});

describe('the history', () => {
  it('goes by days, with its filters and its older pages', async () => {
    const asked: PieceHistoryQuery[] = [];
    open('/admin/releases/history', {
      pieceHistory: async (query) => {
        asked.push(query);
        if (query.q === 'nada') return { events: [], next: null };
        if (query.before)
          return {
            events: [
              event({ at: '2026-12-01T15:00:00Z', action: 'upload', version: 1, from: null }),
            ],
            next: null,
          };
        return {
          events: [
            event({ action: 'restore', version: 1, from: 2, reason: 'traía un error' }),
            event({
              item: 'curriculum:malla',
              kind: 'curriculum',
              title: 'La malla',
              courseId: null,
              assessmentId: null,
              action: 'restore',
              from: null,
            }),
          ],
          next: 'mas',
        };
      },
    });
    expect(await screen.findByText('Versión 2 → 1')).toBeInTheDocument();
    expect(
      await screen.findByText('Biología celular, Certamen 2. Motivo: traía un error'),
    ).toBeInTheDocument();
    await click('Ver más antiguas');
    expect(
      await screen.findByRole('heading', { name: 'Martes, 1 de diciembre' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver más antiguas' })).not.toBeInTheDocument();
    await click('Mazos');
    await click('Ramo: Todos los ramos');
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Física' }));
    await click('Fecha: Cualquier fecha');
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Últimos 7 días' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar una pieza' }), 'nada');
    expect(await screen.findByText('Nada coincide con esos filtros.')).toBeInTheDocument();
    expect(asked.at(-1)).toMatchObject({ kind: 'deck', course: 'fisica', q: 'nada' });
    expect(asked.at(-1)!.from).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it('can be read again when it fails', async () => {
    let broken = true;
    open('/admin/releases/history', {
      pieceHistory: async () => {
        if (broken) throw new ApiRequestError(500, 'internal', 'Se cayó.');
        return { events: [], next: null };
      },
    });
    expect(await screen.findByText('Se cayó.')).toBeInTheDocument();
    broken = false;
    await click('Reintentar');
    expect(await screen.findByText('Nada coincide con esos filtros.')).toBeInTheDocument();
  });
});

const version = (n: number, o: Partial<PieceVersion> = {}): PieceVersion => ({
  ...{
    version: n,
    base: n > 1 ? n - 1 : null,
    status: 'ready',
    error: null,
    summary,
    warnings: [],
  },
  ...{ uploadedBy: 'claude', uploadedAt: '2026-12-20T15:00:00Z' },
  published: [{ at: '2026-12-20T16:00:00Z', by: 'ana', action: 'publish', reason: null }],
  ...o,
});
const piece = (o: Partial<PieceDetail> = {}): PieceDetail => ({
  ...{ id: 'deck:1', kind: 'deck', title: 'Agua', courseId: BC, assessmentId: `${BC}/certamen-2` },
  ...{ withdrawnAt: null, withdrawnReason: null, live: 2 },
  versions: [version(3, { published: [] }), version(2), version(1)],
  ...o,
});
const row = (n: number) => screen.findByRole('listitem', { name: `Versión ${n}` });

describe('a piece', () => {
  it('shows its versions and what each one changes', async () => {
    const card = (key: string, before: string | null, after: string | null) => ({
      ...{ key, code: `T-${key}`, change: 'changed' as const },
      before: before === null ? null : { front: '', back: before },
      after: after === null ? null : { front: '', back: `${after}<img src="/i">` },
    });
    open('/admin/releases/pieces/deck%3A1', {
      piece: async () => piece(),
      pieceChanges: async (_id, n, after) => {
        if (n === 1) return { changes: [], next: null };
        if (after)
          return { changes: [card('b', null, 'tres'), card('c', 'cuatro', null)], next: null };
        const whole = { ...card('@deck', 'x', 'y'), code: null };
        return { changes: [whole, card('a', 'uno', 'dos')], next: 20 };
      },
    });
    expect(
      await screen.findByText(
        'Mazo de Biología celular, Certamen 2. En el sitio está la versión 2.',
      ),
    ).toBeInTheDocument();
    const route = screen.getByRole('navigation', { name: 'Ruta' });
    expect(within(route).getByRole('link', { name: 'Publicaciones' })).toBeInTheDocument();
    const menu = screen.getByRole('navigation', { name: 'Menú del sitio' });
    expect(within(menu).getByRole('link', { name: 'Publicaciones' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const last = await row(3);
    expect(within(last).getByText('Por publicar')).toBeInTheDocument();
    await userEvent.click(within(last).getByRole('button', { name: 'Ver cambios' }));
    expect(await within(last).findByText('T-a')).toBeInTheDocument();
    expect(within(last).getByRole('img')).toHaveAttribute('src', '/i');
    await userEvent.click(within(last).getByRole('button', { name: 'Ver más cambios' }));
    expect(await within(last).findByText('T-b')).toBeInTheDocument();
    await userEvent.click(within(last).getByRole('button', { name: 'Ocultar cambios' }));
    expect(within(last).queryByText('T-a')).not.toBeInTheDocument();
    const first = await row(1);
    await userEvent.click(within(first).getByRole('button', { name: 'Ver cambios' }));
    expect(await within(first).findByText(/Lo que se lee es igual/)).toBeInTheDocument();
  });

  it('goes back to a version, publishes the newest and leaves the site', async () => {
    let live: number | null = 2;
    const publishPieces = vi.fn(async (body: { items: { to: number | null }[] }) => {
      live = body.items[0]!.to;
      return { publication: 1 };
    });
    open('/admin/releases/pieces/deck%3A1', { piece: async () => piece({ live }), publishPieces });
    await userEvent.click(within(await row(1)).getByRole('button', { name: 'Volver a esta' }));
    const back = await screen.findByRole('alertdialog', { name: 'Volver a la versión 1' });
    await userEvent.type(within(back).getByRole('textbox'), 'traía un error');
    await userEvent.click(within(back).getByRole('button', { name: 'Volver a esta versión' }));
    expect(await screen.findByText('La versión 1 ya está en el sitio.')).toBeInTheDocument();
    await waitFor(async () =>
      expect(within(await row(1)).getByText('En el sitio')).toBeInTheDocument(),
    );

    await userEvent.click(within(await row(3)).getByRole('button', { name: 'Publicar' }));
    const newer = await screen.findByRole('alertdialog', { name: 'Publicar la versión 3' });
    await userEvent.click(within(newer).getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('La versión 3 ya está en el sitio.')).toBeInTheDocument();

    await click('Retirar del sitio');
    const off = await screen.findByRole('alertdialog', { name: 'Retirar del sitio' });
    const confirm = within(off).getByRole('button', { name: 'Retirar' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(off).getByRole('textbox', { name: 'Por qué' }), 'un reclamo');
    await userEvent.click(confirm);
    expect(await screen.findByText('Ya no está en el sitio.')).toBeInTheDocument();
    expect(publishPieces.mock.calls.map(([body]) => body)).toEqual([
      { items: [{ id: 'deck:1', from: 2, to: 1 }], reason: 'traía un error' },
      { items: [{ id: 'deck:1', from: 1, to: 3 }] },
      { items: [{ id: 'deck:1', from: 3, to: null }], reason: 'un reclamo' },
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Retirar del sitio' })).not.toBeInTheDocument(),
    );
  });

  it('says why it could not, and closes', async () => {
    open('/admin/releases/pieces/deck%3A1', {
      piece: async () => piece(),
      publishPieces: async () => Promise.reject(new ApiRequestError(409, 'x', 'deck:1 cambió.')),
    });
    await userEvent.click(within(await row(3)).getByRole('button', { name: 'Publicar' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('«Agua» cambió.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it.each([
    ['needs_answer', 'Pregunta algo'],
    ['failed', 'Falló'],
  ] as const)('that is not ready says so (%s)', async (status, said) => {
    const off = [
      { at: '2026-12-20T16:00:00Z', by: 'ana', action: 'withdraw' as const, reason: 'x' },
    ];
    const versions = [
      version(2, { status, published: [], error: 'Sin imágenes' }),
      version(1, { published: off }),
    ];
    open('/admin/releases/pieces/deck%3A1', { piece: async () => piece({ live: null, versions }) });
    const newest = await row(2);
    expect(within(newest).getByText(said)).toBeInTheDocument();
    expect(within(newest).queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument();
    expect(within(await row(1)).getByText(/^Retirada el/)).toBeInTheDocument();
    expect(screen.getByText(/No está en el sitio\.$/)).toBeInTheDocument();
  });

  it('that left the site says why before it is published again', async () => {
    const off = { live: null, withdrawnReason: 'un reclamo' };
    open('/admin/releases/pieces/deck%3A1', { piece: async () => piece(off) });
    expect(await screen.findByText(/No está en el sitio\. Se retiró: un reclamo$/)).toBeVisible();
    await userEvent.click(within(await row(2)).getByRole('button', { name: 'Publicar' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar la versión 2' });
    expect(within(dialog).getByText('Se retiró: un reclamo')).toBeInTheDocument();
  });

  it('finds the story of a card by its code or its words', async () => {
    const history = [{ version: 1, at: '2026-12-20T15:00:00Z', change: 'added' as const }];
    open('/admin/releases/pieces/deck%3A1', {
      piece: async () => piece(),
      pieceEntries: async (_id, q) => ({
        entries:
          q === 'nada'
            ? []
            : [
                { key: 'a:0', code: 'T-1', text: '¿Fémur?', history },
                { key: 's', code: null, text: 'Una sección', history },
              ],
      }),
    });
    const search = await screen.findByRole('searchbox', { name: 'Buscar una tarjeta' });
    await userEvent.type(search, 'fémur');
    expect(await screen.findByText('T-1')).toBeInTheDocument();
    expect(screen.getAllByText('Versión 1 · Entra · 20 de diciembre de 2026')).toHaveLength(2);
    await userEvent.clear(search);
    await userEvent.type(search, 'nada');
    expect(await screen.findByText('Ninguna lo tiene.')).toBeInTheDocument();
  });

  it('warns of the answers that stop counting, and does not say it failed when it is not known', async () => {
    const quiz = { id: 'quiz:3', kind: 'quiz' as const, title: 'Práctica' };
    const versions = [
      version(3, { published: [], summary: { ...summary, answers: 1 }, base: 2 }),
      version(2),
      version(1, { published: [] }),
    ];
    open('/admin/releases/pieces/quiz%3A3', {
      piece: async () => piece({ ...quiz, versions }),
      publishPieces: async () => Promise.reject(new ApiRequestError(0, 'offline', 'Sin conexión')),
    });
    await userEvent.click(within(await row(3)).getByRole('button', { name: 'Publicar' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Publicar la versión 3' });
    expect(within(dialog).getByText(/^En una cambia el enunciado/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Mira el historial antes');
    expect(within(dialog).getByRole('button', { name: 'Publicar' })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    // One that never was on the site is published, not gone back to.
    await userEvent.click(within(await row(1)).getByRole('button', { name: 'Publicar' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Publicar la versión 1' });
    expect(within(dialog).getByText(/^En las preguntas donde cambie/)).toBeInTheDocument();
  });

  it('has nothing to say of the progress in an old article', async () => {
    const versions = [version(2), version(1, { published: [] })];
    open('/admin/releases/pieces/note%3AA', {
      piece: async () => piece({ id: 'note:A', kind: 'note', live: 2, versions }),
    });
    await userEvent.click(within(await row(1)).getByRole('button', { name: 'Publicar' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar la versión 1' });
    expect(within(dialog).queryByText(/avance|respondió/)).not.toBeInTheDocument();
  });

  it('keeps the changes it has when the next ones fail, and says when the search fails', async () => {
    let broken = true;
    const same = { front: 'uno', back: '' };
    const change = {
      key: 'a:0',
      code: 'T-a',
      change: 'changed' as const,
      before: same,
      after: same,
    };
    open('/admin/releases/pieces/deck%3A1', {
      piece: async () => piece(),
      pieceChanges: async (_id, _n, after) => {
        if (after && broken) throw new ApiRequestError(500, 'internal', 'Se cayó.');
        return after ? { changes: [], next: null } : { changes: [change], next: 20 };
      },
      pieceEntries: async () => {
        if (broken) throw new ApiRequestError(500, 'internal', 'Sin búsqueda.');
        const entry = (i: number) => ({
          key: String(i),
          code: null,
          text: `t${String(i)}`,
          history: [],
        });
        return { entries: Array.from({ length: 20 }, (_, i) => entry(i)) };
      },
    });
    await userEvent.click(within(await row(3)).getByRole('button', { name: 'Ver cambios' }));
    expect(await screen.findByText(/^El texto es el mismo/)).toBeInTheDocument();
    await click('Ver más cambios');
    expect(await screen.findByText('Se cayó.')).toBeInTheDocument();
    expect(screen.getByText('T-a')).toBeInTheDocument();
    broken = false;
    await click('Reintentar');
    await waitFor(() => expect(screen.queryByText('Se cayó.')).not.toBeInTheDocument());
    broken = true;
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar una tarjeta' }), 'fémur');
    expect(await screen.findByText('Sin búsqueda.')).toBeInTheDocument();
    broken = false;
    await click('Reintentar');
    expect(await screen.findByText(/^Son las primeras 20/)).toBeInTheDocument();
  });

  it('has nothing to search in one without parts, and can be read again when it fails', async () => {
    let broken = true;
    const versions = [version(1, { published: [] })];
    open('/admin/releases/pieces/curriculum%3Amalla', {
      piece: async () => {
        if (broken) throw new ApiRequestError(500, 'internal', 'Se cayó.');
        return piece({
          kind: 'curriculum',
          title: 'La malla',
          courseId: null,
          assessmentId: null,
          live: null,
          versions,
        });
      },
      pieceChanges: async () => {
        if (!broken) throw new ApiRequestError(500, 'internal', 'Tampoco.');
        return { changes: [], next: null };
      },
    });
    expect(await screen.findByText('Se cayó.')).toBeInTheDocument();
    broken = false;
    await click('Reintentar');
    expect(await screen.findByText('Malla. No está en el sitio.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await click('Ver cambios');
    expect(await screen.findByText('Tampoco.')).toBeInTheDocument();
    broken = true;
    await click('Reintentar');
    expect(await screen.findByText(/Lo que se lee es igual/)).toBeInTheDocument();
    await click('Publicar');
    const dialog = await screen.findByRole('alertdialog', { name: 'Publicar la versión 1' });
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
  });
});

it.each(['/admin/releases/history', '/admin/releases/pieces/deck%3A1'])(
  'there is no %s where the whole draft is published at once',
  async (path) => {
    open(path, {}, false);
    expect(
      await screen.findByRole('heading', { name: 'Esta página no aparece ni en el Netter' }),
    ).toBeInTheDocument();
  },
);
