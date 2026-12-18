// Tests the cards page's list header: the count, «Plegar todas las clases» only with more than one lecture and its
// toggle, a search the page cannot read, and the list's place while a reading is on its way.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithServices } from '../../../../test/cardsUiRender';
import { CARD_INDEX } from '../../../../test/fixtures/cards';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { cardsScope } from '../../../catalog/model/scope';
import { buildAnkiTree } from '../../../catalog/model/tree';
import type { CourseDeckNode } from '../../../catalog/model/tree';
import { useCardsBody } from '../../hooks/useCardsBody';
import { explorerNotes } from '../../model/explorer';
import { CardsListView } from '../CardsListView';

const read = vi.hoisted((): { data: unknown; waiting: boolean; error: string | null } => ({
  data: undefined,
  waiting: false,
  error: null,
}));

vi.mock('../../hooks/useCardsData', () => ({ useCardsData: () => ({ data: read.data }) }));
vi.mock('../../hooks/useFailed', () => ({ useFailed: () => ({ data: new Set() }) }));
vi.mock('../../hooks/useTextMatch', () => ({
  useTextMatch: () => ({ keys: null, error: read.error, waiting: read.waiting }),
}));
vi.mock('../../hooks/useDayCards', () => ({
  useDayCards: () => ({ value: null, waiting: false }),
}));
vi.mock('../../hooks/useThumbQuery', () => ({ useThumbQuery: () => null }));

const TREE = buildAnkiTree(CATALOG);
const NODE = TREE.nodes.find((n) => n.assessmentId === CARD_INDEX.assessmentId) as CourseDeckNode;
const SCOPE = cardsScope(CATALOG, NODE);

/** The test notes, with the second one moved to another deck so that the list has two lectures. */
const twoLectures = {
  ...CARD_INDEX,
  notes: CARD_INDEX.notes.map((n, i) =>
    i === 1 ? { ...n, cards: n.cards.map((c) => ({ ...c, deckId: '21' })) } : n,
  ),
};

function open(index = twoLectures, url = '/cards') {
  read.data = {
    notes: explorerNotes([index], (id) => id, new Map()),
    prefs: { fullAnki: false },
  };
  function Page() {
    const b = useCardsBody(SCOPE, TREE);
    return <CardsListView b={b} scope={SCOPE} onOpen={vi.fn()} reveal={null} />;
  }
  return renderWithServices(<Page />, { route: url });
}

beforeEach(() => {
  read.data = undefined;
  read.waiting = false;
  read.error = null;
});

describe('CardsListView', () => {
  it('with several lectures offers to fold them all, and then to unfold them', async () => {
    open();
    expect(screen.getByText(/3 notas · 4 tarjetas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Plegar todas las clases' }));
    expect(screen.getByRole('button', { name: 'Desplegar todas' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desplegar todas' }));
    expect(screen.getByRole('button', { name: 'Plegar todas las clases' })).toBeInTheDocument();
  });

  it('with one lecture there is nothing to fold all of', () => {
    open(CARD_INDEX);
    expect(screen.getByText(/3 notas · 4 tarjetas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Plegar todas|Desplegar todas/ })).toBeNull();
  });

  it('while a reading is on its way the count is a placeholder and practice is off', () => {
    read.waiting = true;
    open();
    expect(screen.queryByText(/notas/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Practicar estas' })).toBeNull();
    expect(screen.getByText('Practicar estas')).toHaveAttribute('aria-disabled', 'true');
  });

  it('when the filters leave nothing, it says so', () => {
    open(twoLectures, '/cards?kind=image&state=hard');
    expect(screen.getByText('Ninguna tarjeta coincide con estos filtros.')).toBeInTheDocument();
  });

  it('a search that cannot be read says why', () => {
    read.error = 'Falta cerrar la comilla.';
    open();
    expect(screen.getByText('No se entiende la búsqueda')).toBeInTheDocument();
    expect(screen.getByText('Falta cerrar la comilla.')).toBeInTheDocument();
  });
});
