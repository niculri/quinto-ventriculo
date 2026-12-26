// A student's usage events on the real pages: pages, a note read, a study session, the atlas without its text and a
// plate; nothing without the privacy policy in force accepted, nor in the admin mode.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_VERSIONS } from '@qv/schema';
import type { PlateSearchResponse } from '@qv/schema/plates';
import type { ActivityEvent } from '@qv/schema/user';
import { cardText } from '../../../test/dom';
import { fakeApi } from '../../../test/fakes/api';
import { DECK, DECK_PATH } from '../../../test/fixtures/deck';
import { renderApp } from '../../../test/render';
import { localAccountRepository } from '../../account/api/repository';
import { localAdminRepository } from '../../admin/api/repository';
import { localStudyRepository } from '../../progress/api/repository';
import { localActivityRepository } from '../api/repository';

const NOTE_PATH = '/semesters/2/courses/biologia-celular/notes/11-traduccion';
const REVIEW_PATH = '/semesters/1/courses/anatomia-1/anki/certamen-1/review';
const START = new Date('2026-11-10T12:00:00-03:00').getTime();

let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

/** The tab hides (the recorder sends everything) and shows again. */
async function hideAndShow(activity: ReturnType<typeof localActivityRepository>, n: number) {
  visibility = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(activity.events().length).toBeGreaterThanOrEqual(n));
  visibility = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  return activity.events();
}

/** A study repository where the cards of the fixture's deck were already seen, for the final review. */
async function seenDeck() {
  const study = localStudyRepository(null, { welcomeSeen: true });
  await study.setDeckActivations([{ deckId: '5', active: true }]);
  for (const c of DECK.cards.filter((x) => x.deckId === '20')) {
    await study.recordReview({
      card: { noteGuid: c.noteGuid, ord: c.ord, deckId: c.deckId },
      expectedUpdatedAt: null,
      rating: 3,
      queueBefore: 'new',
      interval: 2,
      lastInterval: 0,
      durationMs: 4000,
      state: {
        phase: 'review',
        interday: true,
        remainingSteps: 0,
        due: new Date(START + 2 * 86_400_000).toISOString(),
        interval: 2,
        stability: 2.3,
        difficulty: 3,
        reps: 1,
        lapses: 0,
        lastReview: new Date(START - 1000).toISOString(),
        suspended: false,
        leech: false,
      },
      bury: [],
      buriedUntil: null,
    });
  }
  return study;
}

const without = (events: ActivityEvent[]) =>
  events.map((e) => {
    const { at: _at, device: _device, ...rest } = e as ActivityEvent & { visit?: string };
    return 'visit' in rest ? { ...rest, visit: 'v' } : rest;
  });

/** The clock of the recorder's timer too: a test of what it does not record moves it past a sending. */
function fakeSending() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(START);
}

const pastASending = () => act(() => vi.advanceTimersByTimeAsync(60_000));

describe('the usage of a student', () => {
  it('a note read: the page seen, then its seconds with the tab visible each time it hides', async () => {
    const activity = localActivityRepository();
    renderApp(NOTE_PATH, { activity });
    await screen.findByRole('heading', { level: 1, name: 'Traducción' });
    vi.setSystemTime(START + 95_000);
    const first = await hideAndShow(activity, 2);
    expect(without(first)).toEqual([
      { kind: 'page_view', path: NOTE_PATH },
      { kind: 'note_read', note: '11-traduccion', visit: 'v', seconds: 95 },
    ]);
    expect(first[1]).toMatchObject({
      device: 'computer',
      at: new Date(START + 95_000).toISOString(),
    });
    vi.setSystemTime(START + 95_000 + 600_000);
    const second = await hideAndShow(activity, 3);
    expect(second[2]).toMatchObject({ kind: 'note_read', seconds: 600 });
    expect((second[2] as { visit: string }).visit).toBe((second[1] as { visit: string }).visit);
  });

  it('a study session: the deck studied, the cards answered and the time, on hiding', async () => {
    const study = localStudyRepository(null, { welcomeSeen: true });
    await study.setDeckActivations([{ deckId: '5', active: true }]);
    const activity = localActivityRepository();
    renderApp(`${DECK_PATH}/study`, { study, activity });
    await cardText(/Frente de la tarjeta/);
    vi.setSystemTime(START + 40_000);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    fireEvent.keyDown(window, { key: '2' });
    await waitFor(async () => expect(await study.ratedSince(new Date(0))).toHaveLength(1));
    const events = await hideAndShow(activity, 2);
    expect(without(events).at(-1)).toEqual({
      kind: 'study_session',
      deck: '20',
      visit: 'v',
      cards: 1,
      seconds: 40,
      final: false,
      finished: false,
    });
  });

  it('the final review: a study session marked as such, whose last part says it reached the end', async () => {
    const study = await seenDeck();
    const activity = localActivityRepository();
    renderApp(REVIEW_PATH, { study, activity });
    await userEvent.click(await screen.findByRole('button', { name: /^Todo lo visto/ }));
    await cardText(/Frente de la tarjeta/);
    vi.setSystemTime(START + 30_000);
    for (const left of [2, 1]) {
      fireEvent.keyDown(window, { key: ' ' });
      await cardText(/Reverso de la tarjeta/);
      fireEvent.keyDown(window, { key: 'Enter' });
      expect(await screen.findByText(`Repaso final · quedan ${left}`)).toBeInTheDocument();
      await cardText(/Frente de la tarjeta/);
    }
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    fireEvent.keyDown(window, { key: 'Enter' });
    await screen.findByRole('heading', { name: 'Terminaste el repaso' });
    const events = await hideAndShow(activity, 2);
    expect(without(events).filter((e) => e.kind === 'study_session')).toEqual([
      {
        kind: 'study_session',
        deck: expect.stringMatching(/^\d+$/) as string,
        visit: 'v',
        cards: 3,
        seconds: 30,
        final: true,
        finished: true,
      },
    ]);
  });

  it('an atlas search: the books and how many plates, never its text; and the plate opened', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const activity = localActivityRepository();
    const found = (q: string): PlateSearchResponse => ({
      query: q,
      corrected: null,
      total: 7,
      similar: 0,
      books: [{ id: 'atlas', count: 7, similar: 0 }],
      synonyms: null,
      plates: [
        {
          id: 'atlas:p-1',
          bookId: 'atlas',
          plateCode: 'P-1',
          printedPage: null,
          title: 'Lámina 1',
          score: 1,
          similar: false,
          width: 1000,
          height: 1300,
          thumb: { media: 'plates/1.webp', src: '/media/plates/1.webp' },
          marks: [],
          hits: [],
        },
      ],
      next: null,
    });
    const api = fakeApi({
      plateBooks: async () => ({ books: [] }),
      plateSearch: async (s) => found(s.q),
    });
    renderApp('/plates', { api, activity });
    await user.type(
      await screen.findByRole('searchbox', { name: 'Buscar en las láminas' }),
      'frenico{Enter}',
    );
    const card = await screen.findByRole('button', { name: /^Abrir la lámina/ });
    await user.click(card);
    const events = await hideAndShow(activity, 3);
    expect(without(events)).toEqual([
      { kind: 'page_view', path: '/plates' },
      { kind: 'atlas_search', books: [], results: 7 },
      { kind: 'plate_open', plate: 'atlas:p-1' },
    ]);
    expect(JSON.stringify(events)).not.toContain('frenico');
    expect(within(screen.getByRole('main')).getAllByText(/Lámina 1/).length).toBeGreaterThan(0);
  });

  it('nothing without the privacy policy in force accepted', async () => {
    fakeSending();
    const activity = localActivityRepository();
    const account = localAccountRepository({
      initial: {
        accepted: {
          terms: LEGAL_VERSIONS.terms.version,
          privacy: '6',
          acceptedAt: '2026-11-08T12:00:00.000Z',
        },
      },
    });
    renderApp('/settings/account', { activity, account });
    await screen.findByRole('heading', { level: 1 });
    await pastASending();
    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(activity.events()).toEqual([]);
  });

  it('nothing in the admin mode', async () => {
    fakeSending();
    window.localStorage.setItem('qv-admin-mode', 'admin');
    const activity = localActivityRepository();
    renderApp(NOTE_PATH, {
      activity,
      admin: localAdminRepository({ admin: true }),
      adminApi: fakeApi(),
    });
    await screen.findByRole('heading', { level: 1, name: 'Traducción' });
    await pastASending();
    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(activity.events()).toEqual([]);
  });
});
