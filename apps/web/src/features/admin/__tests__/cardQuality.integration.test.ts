// Tests «Calidad de las tarjetas» in the panel: the hardest and the suspicious of a course, an assessment or a week,
// with their figures and links, a database without the summary, a summary not made yet, the CSV file and a failure.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardQuality, CardQualityReport } from '@qv/schema';
import { ApiRequestError } from '../../../shared/lib/api';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../api/repository';

const admin = () => localAdminRepository({ admin: true, email: 'dueno@ug.uchile.cl' });

afterEach(() => {
  vi.restoreAllMocks();
});

const card = (over: Partial<CardQuality> = {}): CardQuality => ({
  noteGuid: 'cloze-1',
  ord: 1,
  deckId: '20',
  version: 2,
  students: 12,
  firstView: { n: 12, again: 4, low: 0.1381, high: 0.6094 },
  reviews: { n: 40, again: 10, low: 0.1422, high: 0.4004 },
  predicted: { n: 30, again: 9, expected: 0.1 },
  medianMs: 1450,
  suspended: 3,
  buried: 1,
  flagged: 2,
  leeches: 1,
  openReports: 1,
  reasons: ['unexpected', 'fast'],
  ...over,
});

const report = (
  deckId: string,
  over: Partial<Extract<CardQualityReport, { status: 'ok' }>> = {},
): CardQualityReport => ({
  status: 'ok',
  deckId,
  refreshedAt: '2026-11-26T09:37:00.000Z',
  minStudents: 5,
  measured: 2,
  few: 4,
  hardest: [
    card(),
    card({ noteGuid: 'oclusion-1', ord: 0, reasons: [], openReports: 0, flagged: 0, leeches: 0 }),
    card({
      noteGuid: 'fuera',
      ord: 0,
      deckId: '999',
      version: null,
      firstView: null,
      reviews: null,
      predicted: null,
      medianMs: null,
      reasons: [],
      openReports: 3,
      flagged: 0,
      leeches: 2,
    }),
  ],
  suspicious: [card()],
  ...over,
});

function open(answer: (deckId: string) => Promise<CardQualityReport>) {
  const asked: string[] = [];
  renderApp('/admin/cards', {
    admin: admin(),
    api: fakeApi({
      cardQuality: async (deckId) => {
        asked.push(deckId);
        return answer(deckId);
      },
    }),
  });
  return asked;
}

describe('«Calidad de las tarjetas»', () => {
  it('the hardest of the course: front and code from the index, the rates with their intervals, the links', async () => {
    const asked = open(async (deck) => report(deck));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Calidad de las tarjetas' }),
    ).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Las más difíciles' });
    const rows = () => within(table).getAllByRole('row').slice(1);
    const [first, second] = rows();
    expect(asked).toEqual(['3']);
    expect(
      await within(first!).findByRole('link', { name: 'Abrir en el explorador' }),
    ).toHaveAttribute(
      'href',
      '/semesters/1/courses/anatomia-1/anki/certamen-1/cards?card=1%3Acloze-1',
    );
    expect(first).toHaveTextContent('La columna tiene […] vértebras […]');
    expect(first).toHaveTextContent('T-PR-01-002 · v2 · Certamen 1 › S1 - Semana de prueba');
    const cells = (row: HTMLElement) =>
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent);
    expect(cells(first!)).toEqual([
      '12',
      '33 %14–61 %',
      '25 %14–40 %',
      '10 %de 30',
      '1,5 s',
      '43 suspendidas, 1 enterrada',
    ]);
    expect(first).toHaveTextContent('Falla más de lo esperado');
    expect(first).toHaveTextContent('2 con bandera · 1 sanguijuela');
    expect(within(first!).getByRole('link', { name: '1 reporte' })).toHaveAttribute(
      'href',
      '/admin/reports',
    );
    expect(second).toHaveTextContent('Vértebra de prueba');
    expect(second).not.toHaveTextContent('bandera');
    // A card of a deck the catalog no longer has: its figures without the explorer, and «—» where there are none.
    const third = rows()[2]!;
    expect(
      within(third)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['3 reportes']);
    expect(cells(third).slice(1, 5)).toEqual(['—', '—', '—', '—']);
    expect(third).toHaveTextContent('2 sanguijuelas');
    expect(
      screen.getByText(
        'Calculado el 26 de noviembre de 2026 a las 06:37 · 2 tarjetas con cifras · 4 con menos de 5 estudiantes',
      ),
    ).toBeInTheDocument();
  });

  it('narrows to the assessment and the week, and the suspicious list says why', async () => {
    const asked = open(async (deck) => report(deck));
    await screen.findByRole('table', { name: 'Las más difíciles' });
    await userEvent.click(screen.getByRole('button', { name: 'Certamen: Todo el ramo' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Certamen 1' }));
    await waitFor(() => expect(asked).toEqual(['3', '4']));
    await userEvent.click(screen.getByRole('button', { name: 'Semana o clase: Todo el certamen' }));
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'S1 - Semana de prueba' }),
    );
    await waitFor(() => expect(asked).toEqual(['3', '4', '5']));
    await userEvent.click(screen.getByRole('button', { name: 'Ramo: Anatomía I' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Anatomía I' }));
    expect(screen.getByRole('button', { name: 'Semana o clase: Todo el certamen' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /^Las sospechosas/ }));
    const table = await screen.findByRole('table', { name: 'Las sospechosas' });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(table).toHaveTextContent('Respuesta en menos de 2 s');
  });

  it('going back from a card finds the scope and the list as they were', async () => {
    const { router } = renderApp('/admin/cards', {
      admin: admin(),
      api: fakeApi({ cardQuality: async (deck) => report(deck) }),
    });
    await screen.findByRole('table', { name: 'Las más difíciles' });
    await userEvent.click(screen.getByRole('button', { name: 'Certamen: Todo el ramo' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Certamen 1' }));
    await userEvent.click(screen.getByRole('button', { name: /^Las sospechosas/ }));
    await screen.findByRole('table', { name: 'Las sospechosas' });
    await userEvent.click(await screen.findByRole('link', { name: 'Abrir en el explorador' }));
    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Las sospechosas' })).toBeNull(),
    );
    await act(async () => router.navigate(-1));
    expect(await screen.findByRole('table', { name: 'Las sospechosas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Certamen: Certamen 1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Las más difíciles/ }));
    expect(await screen.findByRole('table', { name: 'Las más difíciles' })).toBeInTheDocument();
  });

  it('searches the list by text or code, sorts by a column and opens a card over the page', async () => {
    open(async (deck) => report(deck));
    const table = await screen.findByRole('table', { name: 'Las más difíciles' });
    const fronts = () =>
      within(table)
        .getAllByRole('rowheader')
        .map((h) => h.textContent);
    await waitFor(() => expect(fronts()[0]).toContain('La columna'));
    await userEvent.type(
      screen.getByRole('searchbox', { name: /Buscar por texto/ }),
      'vertebra de PRUEBA',
    );
    expect(fronts()).toHaveLength(1);
    expect(fronts()[0]).toContain('Vértebra de prueba');
    await userEvent.clear(screen.getByRole('searchbox', { name: /Buscar por texto/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por Estudiantes' }));
    expect(within(table).getByRole('columnheader', { name: /Estudiantes/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await userEvent.click(within(table).getAllByRole('rowheader')[0]!.querySelector('button')!);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/1 de 3/);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Las más difíciles' })).toBeInTheDocument();
  });

  it('exports the list shown as a CSV file named after the scope and the list', async () => {
    const blobs: Blob[] = [];
    const revoked = vi.fn();
    Object.assign(URL, {
      createObjectURL: (b: Blob) => {
        blobs.push(b);
        return 'blob:lista';
      },
      revokeObjectURL: revoked,
    });
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    open(async (deck) => report(deck));
    await screen.findByRole('table', { name: 'Las más difíciles' });
    const button = screen.getByRole('button', { name: /Exportar la lista/ });
    // The file's address is let go a while after the click.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await userEvent.click(button);
      expect(saved).toEqual(['Las más difíciles - Anatomía I.csv']);
      const text = await blobs[0]!.text();
      expect(text.split('\r\n')).toHaveLength(5);
      expect(text).toContain('T-PR-01-002;2;');
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(revoked).toHaveBeenCalledWith('blob:lista');
    } finally {
      vi.useRealTimers();
    }
  });

  it('without rows, with the summary not made yet or a database without it, it says so', async () => {
    open(async (deck) =>
      report(deck, { measured: 0, few: 3, hardest: [], suspicious: [], refreshedAt: null }),
    );
    expect(
      await screen.findByText(
        'Todavía no hay ninguna tarjeta de aquí vista por 5 estudiantes o más.',
      ),
    ).toBeInTheDocument();
    // Its place keeps the longest summary too, hidden: the one that is read is the other.
    expect(
      screen
        .getAllByText('Las cifras todavía no se calculan: se calculan cada noche.')
        .filter((e) => !e.closest('[aria-hidden="true"]')),
    ).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Exportar la lista/ })).toBeDisabled();
  });

  it('a database without the summary: the notice instead of the list', async () => {
    open(async (deckId) => ({ status: 'unavailable', deckId }));
    expect(
      await screen.findByText(/todavía no están disponibles en este sitio/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Las más difíciles' })).toBeNull();
  });

  it('a failure offers to try again, and trying again reads it', async () => {
    let fail = true;
    open(async (deck) => {
      if (fail) throw new ApiRequestError(503, 'card_quality_unavailable', 'No se pudieron leer.');
      return report(deck);
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    fail = false;
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('table', { name: 'Las más difíciles' })).toBeInTheDocument();
  });

  it('without any course with cards there is nothing to ask for', async () => {
    const empty = structuredClone(CATALOG);
    empty.anki.decks = [];
    const asked: string[] = [];
    renderApp('/admin/cards', {
      admin: admin(),
      api: fakeApi({
        catalog: async () => empty,
        cardQuality: async (deckId) => {
          asked.push(deckId);
          return report(deckId);
        },
      }),
    });
    expect(await screen.findByText('Todavía no hay ramos con tarjetas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ramo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ramo' })).toHaveTextContent('—');
    expect(asked).toEqual([]);
  });
});
