// The page «Atlas anatomía» with a made-up atlas: typing, the correction and «as typed», the synonyms, the books, the
// similar plates, «Mostrar más», the viewer with its keys and switches, a failed search and the atlas being updated.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlateSearch } from '@qv/schema/http';
import type { PlateDetail, PlateResult, PlateSearchResponse } from '@qv/schema/plates';
import { ApiRequestError } from '../../../shared/lib/api';
import { storageKeys } from '../../../shared/lib/storage';
import { textNodes } from '../../../test/dom';
import { fakeApi } from '../../../test/fakes/api';
import { renderApp } from '../../../test/render';

const BOOKS = [
  { id: 'atlas', title: 'Atlas de prueba', shortTitle: 'Atlas', edition: '2.ª ed.' },
  { id: 'esquemas', title: 'Esquemas de prueba', shortTitle: 'Esquemas', edition: null },
].map((b) => ({ ...b, language: 'es', subject: 'anatomia', plateCount: 5 }));

const media = (n: number) => ({
  media: `plates/${String(n)}.webp`,
  src: `/media/plates/${String(n)}.webp`,
});

function plate(n: number, over: Partial<PlateResult> = {}): PlateResult {
  return {
    id: `atlas:p-${String(n)}`,
    bookId: 'atlas',
    plateCode: `P-${String(n)}`,
    printedPage: null,
    title: `Lámina ${String(n)}`,
    score: 1,
    similar: false,
    width: 1000,
    height: 1300,
    thumb: media(n),
    marks: [{ id: 0, kind: 'label', text: 'Nervio frénico', box: [0.1, 0.1, 0.2, 0.02] }],
    hits: [{ text: 'Nervio frénico', place: 'label', marks: [0] }],
    ...over,
  };
}

const response = (q: string, over: Partial<PlateSearchResponse> = {}): PlateSearchResponse => ({
  query: q,
  corrected: null,
  total: 1,
  similar: 0,
  books: [
    { id: 'atlas', count: 1, similar: 0 },
    { id: 'esquemas', count: 0, similar: 0 },
  ],
  synonyms: null,
  plates: [plate(1)],
  next: null,
  ...over,
});

function atlas(
  answer: (s: PlateSearch) => PlateSearchResponse | Promise<PlateSearchResponse>,
  detail: Partial<PlateDetail> = {},
) {
  const calls: PlateSearch[] = [];
  const api = fakeApi({
    plateBooks: async () => ({ books: BOOKS }),
    plateSearch: async (s) => {
      calls.push(s);
      return answer(s);
    },
    plate: async (id) => ({
      id,
      bookId: 'atlas',
      bookTitle: 'Atlas de prueba',
      bookShortTitle: 'Atlas',
      edition: null,
      plateCode: 'P-2',
      printedPage: null,
      title: 'Hombro',
      section: null,
      image: { ...media(2), width: 1000, height: 1300 },
      thumb: media(2),
      marks: [],
      terms: [],
      ...detail,
    }),
  });
  return { api, calls };
}

const main = () => screen.getByRole('main');
const cards = () => within(main()).queryAllByRole('button', { name: /^Abrir la lámina/ });

beforeEach(() => localStorage.removeItem(storageKeys.plateView));
afterEach(() => vi.restoreAllMocks());

describe('the page «Atlas anatomía»', () => {
  it('tells what it searches; Enter puts the text in the URL and shows the plates with the words in bold', async () => {
    const user = userEvent.setup();
    const { api } = atlas((s) => response(s.q));
    const { router } = renderApp('/plates', { api });
    expect(await screen.findByRole('heading', { level: 1, name: 'Atlas anatomía' })).toBeVisible();
    expect(screen.getByText(/todas las láminas que nombran lo que buscas/)).toBeInTheDocument();
    const box = screen.getByRole('searchbox', { name: 'Buscar en las láminas' });
    await user.type(box, 'frenico');
    expect(router.state.location.search).toBe('');
    await user.type(box, '{Enter}');
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(router.state.location.search).toBe('?q=frenico');
    expect(screen.getByText('1 lámina nombra «frenico»')).toBeInTheDocument();
    const card = cards()[0]!;
    expect(card).toHaveAccessibleName('Abrir la lámina «Lámina 1»');
    expect(within(card).getByText('Atlas 2.ª ed. · lám. P-1')).toBeInTheDocument();
    expect(within(card).getByText('frénico').tagName).toBe('B');
  });

  it('an example below the box searches for it', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) => response(s.q));
    const { router } = renderApp('/plates', { api });
    await user.click(await screen.findByRole('button', { name: 'plexo braquial' }));
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(router.state.location.search).toBe('?q=plexo+braquial');
    expect(screen.getByRole('searchbox')).toHaveValue('plexo braquial');
    expect(calls.at(0)).toMatchObject({ q: 'plexo braquial', literal: false });
  });

  it('searching again for what is already shown asks for nothing, unless it was searched as typed', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) =>
      s.literal ? response(s.q) : response(s.q, { corrected: 'nervio frénico' }),
    );
    const { router } = renderApp('/plates?q=nervio+frenco', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    const asked = calls.length;
    await user.type(screen.getByRole('searchbox'), '{Enter}');
    expect(calls).toHaveLength(asked);
    expect(router.state.location.search).toBe('?q=nervio+frenco');
    await user.click(
      within(await screen.findByTestId('plate-correction')).getByRole('button', {
        name: 'nervio frenco',
      }),
    );
    await waitFor(() => expect(router.state.location.search).toBe('?q=nervio+frenco&literal=1'));
    await user.type(screen.getByRole('searchbox'), '{Enter}');
    await waitFor(() => expect(router.state.location.search).toBe('?q=nervio+frenco'));
  });

  it('the box follows the URL when the page opens again without a search', async () => {
    const { api } = atlas((s) => response(s.q));
    const { router } = renderApp('/plates?q=nervio', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    await act(() => router.navigate('/plates'));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByText(/todas las láminas que nombran lo que buscas/)).toBeInTheDocument();
  });

  it('the correction: «Buscar en cambio» searches as typed, and «¿Quisiste decir?» goes back', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) =>
      s.literal
        ? response(s.q, { total: 0, plates: [], books: [] })
        : response(s.q, { corrected: 'nervio frénico' }),
    );
    const { router } = renderApp('/plates?q=nervio+frenco', { api });
    const notice = await screen.findByTestId('plate-correction');
    expect(textNodes(notice)).toEqual([
      'Mostrando resultados de',
      ' «',
      'nervio frénico',
      '»',
      'Buscar en cambio',
      ' «',
      'nervio frenco',
      '»',
    ]);
    await user.click(within(notice).getByRole('button', { name: 'nervio frenco' }));
    await screen.findByText('Ninguna lámina nombra «nervio frenco».');
    expect(router.state.location.search).toBe('?q=nervio+frenco&literal=1');
    expect(screen.getByTestId('plate-correction')).toHaveTextContent(
      'Mostrando resultados de «nervio frenco», tal como lo escribiste¿Quisiste decir «nervio frénico»?',
    );
    expect(calls.at(-1)).toMatchObject({ q: 'nervio frenco', literal: true });
    await user.click(screen.getByRole('button', { name: 'nervio frénico' }));
    expect(screen.getByRole('searchbox')).toHaveValue('nervio frénico');
    expect(router.state.location.search).toBe('?q=nervio+fr%C3%A9nico');
  });

  it('says what else it searched: synonyms with «y», the meanings of an acronym with «o»', async () => {
    const { api } = atlas((s) =>
      response(s.q, {
        synonyms:
          s.q === 'vc'
            ? { kind: 'acronym', names: ['vena cava', 'vértebra cervical'] }
            : {
                kind: 'synonyms',
                names: ['redondo mayor', 'redondo grande', 'musculus teres major'],
              },
      }),
    );
    const { router } = renderApp('/plates?q=teres+major', { api });
    const line = await screen.findByTestId('plate-synonyms');
    expect(line).toHaveTextContent(
      'Resultados de «teres major» y sus sinónimos: redondo mayor, redondo grande y musculus teres major.',
    );
    expect(
      within(line)
        .getAllByText(/redondo|musculus/)
        .map((b) => b.tagName),
    ).toEqual(['B', 'B', 'B']);
    await act(() => router.navigate('/plates?q=vc'));
    await waitFor(() =>
      expect(screen.getByTestId('plate-synonyms')).toHaveTextContent(
        '«vc» se busca como vena cava o vértebra cervical.',
      ),
    );
  });

  it('the books: only those with plates, counted without the similar ones; one kept goes in the URL', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) =>
      response(s.q, {
        total: 3,
        similar: 1,
        books: [
          { id: 'atlas', count: 2, similar: 1 },
          { id: 'esquemas', count: 0, similar: 0 },
        ],
        plates: [plate(1), plate(2), plate(3, { similar: true })],
      }),
    );
    const { router } = renderApp('/plates?q=nervio', { api });
    const books = await screen.findByRole('group', { name: 'Libros' });
    expect(
      within(books)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Atlas: 2 láminas']);
    expect(screen.getByText('2 láminas nombran «nervio» · 1 parecida')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Resultados parecidos' }),
    ).toBeInTheDocument();
    await user.click(within(books).getByRole('button', { name: 'Atlas: 2 láminas' }));
    expect(books).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=nervio&book=atlas');
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ books: ['atlas'] }));
    expect(within(books).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });

  it('a book with only similar plates has its chip too, with how many', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) =>
      response(s.q, {
        total: 3,
        similar: 3,
        books: [
          { id: 'atlas', count: 0, similar: 1 },
          { id: 'esquemas', count: 0, similar: 2 },
        ],
        plates: [1, 2, 3].map((n) => plate(n, { similar: true })),
      }),
    );
    const { router } = renderApp('/plates?q=ligamento+raro', { api });
    const books = await screen.findByRole('group', { name: 'Libros' });
    expect(
      within(books)
        .getAllByRole('button')
        .map((b) => [b.getAttribute('aria-label'), b.textContent]),
    ).toEqual([
      ['Atlas: 1 lámina parecida', 'Atlas1 parecida'],
      ['Esquemas: 2 láminas parecidas', 'Esquemas2 parecidas'],
    ]);
    await user.click(within(books).getByRole('button', { name: 'Esquemas: 2 láminas parecidas' }));
    expect(router.state.location.search).toBe('?q=ligamento+raro&book=esquemas');
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ books: ['esquemas'] }));
  });

  it('a link written by hand: its books in lower case, without what cannot be a book', async () => {
    const { api, calls } = atlas((s) => response(s.q));
    renderApp('/plates?q=nervio&book=ATLAS,a+b,atlas', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(calls.at(-1)).toMatchObject({ books: ['atlas'] });
  });

  it('none that names it as written, only similar ones; and nothing at all', async () => {
    const { api } = atlas((s) =>
      s.q === 'zzz'
        ? response(s.q, { total: 0, plates: [], books: [] })
        : response(s.q, { similar: 1, plates: [plate(1, { similar: true })] }),
    );
    renderApp('/plates?q=nervio+raro', { api });
    expect(
      await screen.findByText('Ninguna lámina nombra «nervio raro» tal cual · 1 parecida'),
    ).toBeVisible();
    const user = userEvent.setup();
    const box = screen.getByRole('searchbox');
    await user.clear(box);
    await user.type(box, 'zzz{Enter}');
    expect(await screen.findByText('Ninguna lámina nombra «zzz».')).toBeVisible();
  });

  it('«Mostrar más» asks for the next page and adds it', async () => {
    const user = userEvent.setup();
    const { api, calls } = atlas((s) =>
      s.cursor
        ? response(s.q, { total: 3, plates: [plate(3)], next: null })
        : response(s.q, { total: 3, plates: [plate(1), plate(2)], next: 2 }),
    );
    renderApp('/plates?q=nervio', { api });
    expect(await screen.findByText('3 láminas nombran «nervio» · se muestran 2')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Mostrar más' }));
    await waitFor(() => expect(cards()).toHaveLength(3));
    expect(calls.at(-1)).toMatchObject({ cursor: 2 });
    expect(screen.queryByRole('button', { name: 'Mostrar más' })).toBeNull();
    expect(screen.getByText('3 láminas nombran «nervio»')).toBeVisible();
  });

  it('a card without a plate code gives the page or only the book; without a title, «Lámina sin título»; past three labels, «+N»', async () => {
    const label = (text: string) => ({ text, place: 'label' as const, marks: [0] });
    const { api } = atlas((s) =>
      response(s.q, {
        total: 4,
        books: [
          { id: 'atlas', count: 3, similar: 0 },
          { id: 'esquemas', count: 1, similar: 0 },
        ],
        plates: [
          plate(1, { plateCode: null, printedPage: 12 }),
          plate(2, { plateCode: null, bookId: 'esquemas' }),
          plate(3, {
            title: null,
            hits: [
              'Nervio frénico',
              'Nervio vago',
              'Nervio accesorio',
              'Nervio hipogloso',
              'Nervio glosofaríngeo',
            ].map(label),
          }),
          plate(4, { hits: [] }),
        ],
      }),
    );
    renderApp('/plates?q=nervio', { api });
    await waitFor(() => expect(cards()).toHaveLength(4));
    const [page, bookOnly, untitled, unnamed] = cards() as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    expect(within(page).getByText('Atlas 2.ª ed. · pág. 12')).toBeInTheDocument();
    expect(within(bookOnly).getByText('Esquemas')).toBeInTheDocument();
    expect(untitled).toHaveAccessibleName('Abrir la lámina «Lámina sin título»');
    expect(untitled).toHaveTextContent('Nervio frénico · Nervio vago · Nervio accesorio · +2');
    expect(unnamed).toHaveTextContent(/^Atlas 2\.ª ed\. · lám\. P-4Lámina 4$/);
  });

  it('a book the list does not know goes last, by its id', async () => {
    const { api } = atlas((s) =>
      response(s.q, {
        total: 2,
        books: [
          { id: 'otro', count: 1, similar: 0 },
          { id: 'atlas', count: 1, similar: 0 },
        ],
        plates: [plate(1), plate(2, { bookId: 'otro' })],
      }),
    );
    renderApp('/plates?q=nervio', { api });
    const books = await screen.findByRole('group', { name: 'Libros' });
    expect(
      within(books)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Atlas: 1 lámina', 'otro: 1 lámina']);
    expect(within(cards()[1]!).getByText('otro · lám. P-2')).toBeInTheDocument();
  });

  it('a label the plate does not draw gets its name written over it', async () => {
    const { api } = atlas((s) =>
      response(s.q, {
        plates: [
          plate(1, {
            marks: [
              {
                id: 0,
                kind: 'label',
                text: 'Nervio frénico',
                box: [0.1, 0.1, 0.2, 0.02],
                drawn: false,
              },
            ],
          }),
        ],
      }),
    );
    renderApp('/plates?q=frenico', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(cards()[0]!.querySelector('svg text')?.textContent).toBe('Nervio frénico');
  });

  it('searched as typed when there was nothing to correct: no notice of a correction', async () => {
    const { api, calls } = atlas((s) => response(s.q));
    renderApp('/plates?q=nervio&literal=1', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    await waitFor(() => expect(calls.some((c) => !c.literal)).toBe(true));
    expect(screen.queryByTestId('plate-correction')).toBeNull();
  });

  it('the switches turn the highlight and the names; what is kept is read back', async () => {
    const user = userEvent.setup();
    localStorage.setItem(storageKeys.plateView, JSON.stringify({ highlight: false, names: false }));
    const { api } = atlas((s) => response(s.q));
    renderApp('/plates?q=nervio', { api });
    const highlight = await screen.findByRole('switch', { name: 'Mostrar destacados' });
    const names = screen.getByRole('switch', { name: 'Mostrar nombres agregados' });
    expect(highlight).not.toBeChecked();
    expect(names).toBeDisabled();
    expect(cards()[0]!.querySelector('svg')).toBeNull();
    await user.click(highlight);
    expect(cards()[0]!.querySelector('svg')).not.toBeNull();
    await user.click(names);
    expect(names).toBeChecked();
    expect(JSON.parse(localStorage.getItem(storageKeys.plateView)!)).toEqual({
      highlight: true,
      names: true,
    });
  });

  it.each(['no es JSON', '3', 'null'])(
    'a kept view that cannot be read (%s) starts with both switches on',
    async (kept) => {
      localStorage.setItem(storageKeys.plateView, kept);
      const { api } = atlas((s) => response(s.q));
      renderApp('/plates?q=nervio', { api });
      expect(await screen.findByRole('switch', { name: 'Mostrar destacados' })).toBeChecked();
      expect(screen.getByRole('switch', { name: 'Mostrar nombres agregados' })).toBeChecked();
    },
  );

  it('«Mostrar más» says it is loading, and pressing it again meanwhile asks for nothing more', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { api, calls } = atlas(async (s) => {
      if (!s.cursor) return response(s.q, { total: 3, plates: [plate(1), plate(2)], next: 2 });
      await waiting;
      return response(s.q, { total: 3, plates: [plate(3)], next: null });
    });
    renderApp('/plates?q=nervio', { api });
    await user.click(await screen.findByRole('button', { name: 'Mostrar más' }));
    const loading = await screen.findByRole('button', { name: 'Cargando…' });
    expect(loading).toHaveAttribute('aria-disabled', 'true');
    await user.click(loading);
    release();
    await waitFor(() => expect(cards()).toHaveLength(3));
    expect(calls.filter((c) => c.cursor)).toHaveLength(1);
  });

  it('an image that does not load: the card keeps its place without it', async () => {
    const { api } = atlas((s) => response(s.q));
    renderApp('/plates?q=nervio', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    const img = cards()[0]!.querySelector('img')!;
    fireEvent.error(img);
    await waitFor(() => expect(cards()[0]!.querySelector('img')).toBeNull());
    expect(cards()[0]).toHaveAccessibleName('Abrir la lámina «Lámina 1»');
  });

  it('a search the API refuses says why, without «Reintentar» (it would fail again)', async () => {
    const { api } = atlas(() => {
      throw new ApiRequestError(400, 'plate_search_too_long', 'Busca con 12 palabras o menos.');
    });
    renderApp('/plates?q=nervio', { api });
    expect(await screen.findByText('Busca con 12 palabras o menos.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('a search that fails offers to try again', async () => {
    const user = userEvent.setup();
    let fail = true;
    const { api } = atlas((s) => {
      if (fail) throw new ApiRequestError(500, 'internal', 'falló');
      return response(s.q);
    });
    renderApp('/plates?q=nervio', { api });
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    fail = false;
    await user.click(retry);
    await waitFor(() => expect(cards()).toHaveLength(1));
  });

  it('while the atlas is updated: «Atlas en actualización», with or without a search, and no plates', async () => {
    const updating = () =>
      new ApiRequestError(503, 'plates_updating', 'El atlas se está actualizando.');
    const api = fakeApi({
      plateBooks: async () => {
        throw updating();
      },
      plateSearch: async () => {
        throw updating();
      },
    });
    renderApp('/plates', { api });
    expect(await screen.findByText('Atlas en actualización')).toBeVisible();
    expect(screen.queryByText(/todas las láminas que nombran/)).toBeNull();
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Buscar en las láminas' }),
      'nervio',
    );
    await waitFor(() => expect(screen.getByText('Atlas en actualización')).toBeVisible());
    expect(cards()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });
});

describe('the viewer', () => {
  const shoulder = plate(2, {
    title: 'Hombro',
    marks: [
      { id: 1, kind: 'label', text: 'Músculo deltoides', box: [0.1, 0.1, 0.2, 0.02] },
      { id: 4, kind: 'number', text: '1', box: [0.5, 0.5, 0.02, 0.02] },
    ],
    hits: [
      { text: 'Músculo deltoides', place: 'label', marks: [1] },
      { text: 'nervio axilar', place: 'legend', marks: [4] },
    ],
  });

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
  });

  /** The plate loads at 1000 × 1300 in its 400 × 300 stage, as a browser would. */
  const loadPlate = async (dialog: HTMLElement) => {
    const stage = await within(dialog).findByTestId('image-stage');
    const img = stage.querySelector('img')!;
    vi.spyOn(img, 'naturalWidth', 'get').mockReturnValue(1000);
    vi.spyOn(img, 'naturalHeight', 'get').mockReturnValue(1300);
    fireEvent.load(img);
    return { stage, img };
  };

  it('goes from mark to mark with the arrows; D and N turn the switches, remembered; Esc gives the card back', async () => {
    const user = userEvent.setup();
    const { api } = atlas((s) => response(s.q, { plates: [shoulder] }));
    renderApp('/plates?q=musculo', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    await user.click(cards()[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Hombro' });
    await loadPlate(dialog);
    expect(within(dialog).getByText('Atlas 2.ª ed. · lám. P-2')).toBeInTheDocument();
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
    const list = within(dialog).getByRole('list', { name: 'Rótulos hallados' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Músculo deltoides', '1 · Nervio axilar']);
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: '1 · Nervio axilar' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(dialog.querySelector('svg text')?.textContent).toBe('Nervio axilar');
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Rótulo siguiente' }));
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();

    const names = within(dialog).getByRole('switch', { name: 'Mostrar nombres agregados' });
    await user.keyboard('n');
    expect(names).not.toBeChecked();
    expect(dialog.querySelector('svg text')).toBeNull();
    await user.keyboard('d');
    expect(within(dialog).getByRole('switch', { name: 'Mostrar destacados' })).not.toBeChecked();
    expect(names).toBeDisabled();
    expect(JSON.parse(localStorage.getItem(storageKeys.plateView)!)).toEqual({
      highlight: false,
      names: false,
    });

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cards()[0]).toHaveFocus();
    expect(screen.getByRole('switch', { name: 'Mostrar destacados' })).not.toBeChecked();
  });

  const openShoulder = async (
    over: Partial<PlateResult> = {},
    detail: Partial<PlateDetail> = {},
  ) => {
    const user = userEvent.setup();
    const { api } = atlas((s) => response(s.q, { plates: [{ ...shoulder, ...over }] }), detail);
    renderApp('/plates?q=musculo', { api });
    await waitFor(() => expect(cards()).toHaveLength(1));
    await user.click(cards()[0]!);
    return { user, dialog: await screen.findByRole('dialog') };
  };

  it('← and «Rótulo anterior» go back around the end; a label of the list goes to it', async () => {
    const { user, dialog } = await openShoulder();
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Rótulo anterior' }));
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '1 · Nervio axilar' }));
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();
    await user.keyboard('x');
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();
    expect(within(dialog).getByRole('switch', { name: 'Mostrar destacados' })).toBeChecked();
  });

  it('a plate without labels found nor title: «sin rótulos», and «Cerrar» in the corner closes it', async () => {
    const { user, dialog } = await openShoulder({ title: null, marks: [], hits: [] });
    expect(within(dialog).getByText('sin rótulos')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('sin rótulos')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('the zoom takes its keys first: once zoomed in, the arrows are for the plate and not for the marks', async () => {
    const { user, dialog } = await openShoulder();
    const { img } = await loadPlate(dialog);
    const fitted = img.style.transform;
    await user.keyboard('+');
    const zoomed = img.style.transform;
    expect(zoomed).not.toBe(fitted);
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
    await user.keyboard('0');
    expect(img.style.transform).toBe(fitted);
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('2 de 2')).toBeInTheDocument();
  });

  it('a tap on the stage outside the plate does not close the viewer', async () => {
    const { dialog } = await openShoulder();
    const { stage } = await loadPlate(dialog);
    for (const type of ['pointerdown', 'pointerup'] as const)
      fireEvent(
        stage,
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: 'touch',
          clientX: 5,
          clientY: 5,
        }),
      );
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();
  });

  it('a plate without a signed image: no image, and nothing to zoom', async () => {
    const thumb = { media: 'plates/2.webp' };
    const { user, dialog } = await openShoulder(
      { thumb },
      { image: { ...thumb, width: 1000, height: 1300 } },
    );
    expect(document.querySelector('[data-plate="atlas:p-2"] img')).toBeNull();
    expect(dialog.querySelector('img')).toBeNull();
    expect(within(dialog).queryByTestId('image-stage')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Acercar' }));
    expect(screen.getByRole('dialog')).toBe(dialog);
  });

  it('an image that does not load says so in the viewer, with «Reintentar»', async () => {
    const { dialog } = await openShoulder();
    await waitFor(() => expect(dialog.querySelector('img')).not.toBeNull());
    fireEvent.error(dialog.querySelector('img')!);
    expect(await within(dialog).findByText('No se pudo cargar la imagen')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('the plate zooms in right there, with the highlight zoomed with it, and «Ajustar a la pantalla» puts it back', async () => {
    const { user, dialog } = await openShoulder();
    const { stage, img } = await loadPlate(dialog);
    // (the 1000 × 1300 plate fitted in the 400 × 300 stage)
    const fitted = img.style.transform;
    expect(fitted).toMatch(/scale\(0\.2/);
    expect(within(dialog).getByRole('button', { name: 'Alejar' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Acercar' }));
    expect(img.style.transform).not.toBe(fitted);
    const layer = stage.querySelector<HTMLElement>('div[aria-hidden="true"]')!;
    expect(layer.style.transform).toBe(img.style.transform);
    expect(layer.querySelectorAll('svg rect, svg circle').length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole('button', { name: 'Ajustar a la pantalla' }));
    expect(img.style.transform).toBe(fitted);
  });
});
