// Tests the cards page's virtual list: the photos of a lecture drawn as a grid, and the lecture and topic pinned
// under the site's bar only once the list goes under it.

import { QueriesWrapper } from '../../../../test/QueriesWrapper';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { explorerCard, matched } from '../../../../test/cardsUiFakes';
import { compiled } from '../../../../test/compiled';
import { groupNotes } from '../../model/groups';
import type { Matched } from '../../model/filters';
import { listItems } from '../../model/list';
import { CardList } from '../CardList';

vi.mock('../../model/list', async (original) => {
  const model = await original<{ listItems: typeof listItems }>();
  return { ...model, listItems: vi.fn(model.listItems) };
});

const photo = (guid: string) =>
  matched({
    note: {
      guid,
      kind: 'photo',
      front: `Foto ${guid}`,
      back: `Respuesta ${guid}`,
      topic: 'Láminas',
    },
    cards: [explorerCard(0, { noteGuid: guid, key: `${guid}/0` })],
  });

function list(
  lectures = groupNotes([photo('p1'), photo('p2'), photo('p3')]),
  folded: ReadonlySet<string> = new Set(),
) {
  const onOpen = vi.fn();
  const onFold = vi.fn();
  render(
    <CardList
      lectures={lectures}
      lectureTitle={(id) => `Clase ${id}`}
      hideAnswers={false}
      thumbs={null}
      onOpen={onOpen}
      reveal={null}
      folded={folded}
      onFold={onFold}
    />,
    { wrapper: QueriesWrapper },
  );
  const section = screen.getByRole('region', { name: /Tarjetas|Lista/ });
  const pinned = section.querySelector<HTMLElement>('.sticky > div');
  return { section, pinned, onOpen, onFold };
}

function listAt(top: number, lectures?: Parameters<typeof list>[0], folded?: ReadonlySet<string>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    top,
    width: 360,
    height: 0,
    left: 0,
    right: 360,
    bottom: top,
    x: 0,
    y: top,
    toJSON: () => ({}),
  });
  return list(lectures, folded);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CardList', () => {
  it('a lecture of photos draws them in a grid, two to a row on a phone, and a photo opens its note', async () => {
    const { section, onOpen } = list();
    const cells = [...section.querySelectorAll<HTMLElement>('[data-position]')];
    expect(cells.map((c) => c.getAttribute('data-position'))).toEqual(['0', '1', '2']);
    expect(cells[0]!.closest('.grid')).toBe(cells[1]!.closest('.grid'));
    expect(cells[2]!.closest('.grid')).not.toBe(cells[0]!.closest('.grid'));
    await userEvent.click(cells[2]!);
    expect((onOpen.mock.calls[0]![0] as Matched).note.note.guid).toBe('p3');
  });

  it('a screen reader hears each heading and its count apart, not «Imágenes3 notas»', () => {
    const { section } = list();
    expect(within(section).getByRole('heading', { level: 2 })).toHaveAccessibleName(
      'Clase 20, 3 notas',
    );
    expect(within(section).getByRole('heading', { level: 3 })).toHaveAccessibleName(
      'Imágenes, 3 notas',
    );
  });

  it('while the list is below the site’s bar, its lecture is not pinned', () => {
    const { pinned } = listAt(500);
    expect(pinned).toBeNull();
  });

  it('once the list goes under the bar, its lecture and topic are pinned', () => {
    const { pinned } = listAt(-200);
    expect(pinned).toHaveTextContent('Clase 20› Imágenes');
    // From under the bar, the lecture folds or takes back to its title.
    expect(screen.getByRole('button', { name: 'Plegar Clase 20' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ir al título de Clase 20' })).toBeInTheDocument();
  });

  it('the pinned title folds its lecture and brings the page back to the lecture’s title', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const { onFold } = listAt(-200);
    await userEvent.click(screen.getByRole('button', { name: 'Plegar Clase 20' }));
    expect(onFold).toHaveBeenCalledWith('20');
    expect(scrollTo).toHaveBeenCalledWith({ top: -264 });
  });

  it('the pinned title takes the page to the lecture’s title without folding it', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const { onFold } = listAt(-200);
    await userEvent.click(screen.getByRole('button', { name: 'Ir al título de Clase 20' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: -264 });
    expect(onFold).not.toHaveBeenCalled();
  });

  const inLecture = (guid: string, lectureId: string) => {
    const m = photo(guid);
    return { ...m, note: { ...m.note, lectureId } };
  };

  it('the title of a lecture below the top of the page folds it and the page stays', async () => {
    const lectures = groupNotes([inLecture('a', '20'), inLecture('b', '21')]);
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const { section, onFold } = listAt(500, lectures);
    const [, second] = within(section).getAllByRole('button', { expanded: true });
    await userEvent.click(second!);
    expect(onFold).toHaveBeenCalledWith('21');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('the title of a lecture already scrolled past folds it and brings the page back to it', async () => {
    const lectures = groupNotes([inLecture('a', '20'), inLecture('b', '21')]);
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const { section, onFold } = listAt(-200, lectures);
    await userEvent.click(within(section).getAllByRole('button', { expanded: true })[0]!);
    expect(onFold).toHaveBeenCalledWith('20');
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('a folded lecture says it is closed', () => {
    const { section } = list(undefined, new Set(['20']));
    expect(within(section).getByRole('button', { expanded: false })).toBeInTheDocument();
    expect(section.querySelectorAll('[data-position]')).toHaveLength(0);
  });

  it('a lecture whose notes have no topic pins only the lecture', () => {
    const { pinned } = listAt(-200, groupNotes([matched({ note: { topic: '' } })]));
    expect(pinned?.textContent).toBe('Clase 20');
  });

  it('an empty list pins nothing', () => {
    const { pinned } = listAt(-200, []);
    expect(pinned).toBeNull();
  });

  // What the compiler gives and the coverage run, without it, does not: the layout of a long list is the heaviest step.
  it.skipIf(!compiled)('a scroll draws the list again without laying it out again', async () => {
    const { section } = listAt(500);
    await waitFor(() => expect(section.querySelectorAll('[data-position]')).toHaveLength(3));
    const laidOut = vi.mocked(listItems).mock.calls.length;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: -300,
      width: 360,
      height: 0,
      left: 0,
      right: 360,
      bottom: -300,
      x: 0,
      y: -300,
      toJSON: () => ({}),
    });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    // The pinned title says the list was drawn again, a frame after the scroll.
    expect(await screen.findByRole('button', { name: 'Plegar Clase 20' })).toBeInTheDocument();
    expect(vi.mocked(listItems).mock.calls.length).toBe(laidOut);
  });
});
