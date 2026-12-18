// Tests the table of «Calidad de las tarjetas»: why a card is marked, the singular and plural of what is hidden, and
// the direction a column sorts in when its header is pressed once or twice.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CardQuality } from '@qv/schema';
import { CARD_INDEX } from '../../../../../test/fixtures/cards';
import { CATALOG } from '../../../../../test/fixtures/catalog';
import { renderWithServices } from '../../../../../test/cardsUiRender';
import { buildAnkiTree } from '../../../../catalog/model/tree';
import { qualityRows } from '../../../model/cardQuality';
import { QualityTable } from '../QualityTable';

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
  suspended: 0,
  buried: 0,
  flagged: 0,
  leeches: 0,
  openReports: 0,
  reasons: [],
  ...over,
});

const tree = buildAnkiTree(CATALOG);

function table(cards: CardQuality[]) {
  const rows = qualityRows(cards, [CARD_INDEX], tree);
  return renderWithServices(
    <QualityTable rows={rows} loading={false} empty="Nada por aquí." label="Las difíciles" />,
  );
}

const fronts = () =>
  screen.getAllByRole('rowheader').map((h) => h.querySelector('button > span')?.textContent ?? '');

describe('QualityTable', () => {
  it('says why a card is marked even when it has no flags, leeches or reports', () => {
    table([card({ reasons: ['fast'] })]);
    const row = screen.getAllByRole('row')[1]!;
    expect(row).toHaveTextContent('Respuesta en menos de 2 s');
    expect(row).not.toHaveTextContent('bandera');
    expect(row).not.toHaveTextContent('sanguijuela');
    expect(within(row).queryByRole('link', { name: /reporte/ })).toBeNull();
  });

  it('shows flags and leeches, and a link to the reports, for a card with no reason', () => {
    table([card({ flagged: 1, leeches: 3, openReports: 2 })]);
    const row = screen.getAllByRole('row')[1]!;
    expect(row).toHaveTextContent('1 con bandera · 3 sanguijuelas');
    expect(within(row).getByRole('link', { name: '2 reportes' })).toHaveAttribute(
      'href',
      '/admin/reports',
    );
  });

  it('shows nothing under a card that has no mark at all', () => {
    table([card()]);
    expect(screen.getAllByRole('row')[1]!.querySelector('th span.mt-1')).toBeNull();
  });

  it('a search that no card has says so, and clearing it brings the cards back', async () => {
    table([card()]);
    const box = screen.getByRole('searchbox', { name: /Buscar por texto/ });
    await userEvent.type(box, 'inexistente');
    expect(screen.getByText('Ninguna tarjeta de la lista tiene ese texto.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('0 de 1 tarjeta')).toBeInTheDocument();
    await userEvent.clear(box);
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('counts what is hidden with its singular and its plural', () => {
    table([
      card({ suspended: 1, buried: 1 }),
      card({ noteGuid: 's@/AqX%n?#', ord: 0, suspended: 2, buried: 0 }),
    ]);
    const [one, two] = screen.getAllByRole('row').slice(1);
    expect(one).toHaveTextContent('1 suspendida, 1 enterrada');
    expect(two).toHaveTextContent('2 suspendidas, 0 enterradas');
  });

  it('sorts a column from the highest, then from the lowest when it is pressed again, and a new column starts high', async () => {
    table([
      card({ noteGuid: 's@/AqX%n?#', ord: 0, students: 5 }),
      card({ students: 20 }),
      card({ noteGuid: 'oclusion-1', ord: 0, students: 10 }),
    ]);
    const header = () => screen.getByRole('columnheader', { name: /Estudiantes/ });
    expect(header()).not.toHaveAttribute('aria-sort');
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por Estudiantes' }));
    expect(header()).toHaveAttribute('aria-sort', 'descending');
    expect(fronts()).toEqual([
      'La columna tiene […] vértebras […]',
      'Vértebra de prueba',
      '¿Cuántas vértebras cervicales hay?',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por Estudiantes' }));
    expect(header()).toHaveAttribute('aria-sort', 'ascending');
    expect(fronts()).toEqual([
      '¿Cuántas vértebras cervicales hay?',
      'Vértebra de prueba',
      'La columna tiene […] vértebras […]',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por Mediana' }));
    expect(screen.getByRole('columnheader', { name: /Mediana/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(header()).not.toHaveAttribute('aria-sort');
  });
});
