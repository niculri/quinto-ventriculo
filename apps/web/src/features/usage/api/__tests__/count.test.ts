// Tests of the usage counts: only the page that opens a piece counts it, and a search counts once, when completed.
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsageOpenRequest } from '@qv/schema';
import { nextTurn } from '@qv/test-setup/wait';
import { WRITE_DEFAULTS } from '../../../../app/queryClient';
import { fakeApi } from '../../../../test/fakes/api';
import { fullAnkiStudy } from '../../../../test/fakes/repositories';
import { DECK_PATH } from '../../../../test/fixtures/deck';
import { QUIZ } from '../../../../test/fixtures/quiz';
import { renderApp } from '../../../../test/render';
import { ApiClientContext } from '../../../../shared/hooks/useApi';
import type { ApiClient } from '../../../../shared/lib/api';
import {
  countClick,
  countFriction,
  countFunnel,
  countSearch,
  forgetLastSearch,
  useCountOpen,
} from '../count';

function spyApi() {
  const sent: UsageOpenRequest[] = [];
  const all: UsageOpenRequest[] = [];
  const read: string[] = [];
  const api = fakeApi({
    usageOpen: async (body) => {
      all.push(body);
      if (
        body.kind === 'note' ||
        body.kind === 'deck' ||
        body.kind === 'quiz' ||
        body.kind === 'search'
      ) {
        sent.push(body);
      }
      return { ok: true as const };
    },
  });
  const quiz = api.quiz;
  api.quiz = async (id, signal) => {
    read.push(`quiz:${id}`);
    return quiz(id, signal);
  };
  return { api, sent, all, read };
}

const ARTICLE = '/semesters/2/courses/biologia-celular/notes/11-traduccion';
/** The site, with a way to wait for its reads. */
function openApp(route: string, options: Parameters<typeof renderApp>[1]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: WRITE_DEFAULTS },
  });
  return { ...renderApp(route, { ...options, queryClient: client }), client };
}

/** Every read has answered and what follows from it has run: a count not sent by now is not coming. */
async function settle(client: QueryClient) {
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await act(nextTurn);
}

beforeEach(() => forgetLastSearch());

describe('what is opened', () => {
  it('the same piece is sent once even if the page renders again with another client', async () => {
    const { api, sent } = spyApi();
    let current: ApiClient = api;
    const { rerender } = renderHook(() => useCountOpen('note', 'same-piece-twice'), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(ApiClientContext, { value: current }, children),
    });
    await waitFor(() => expect(sent).toHaveLength(1));
    const other = spyApi();
    current = other.api;
    rerender();
    expect(sent).toEqual([{ kind: 'note', id: 'same-piece-twice' }]);
    expect(other.sent).toEqual([]);
  });

  it('a note counts once, and its «Ponte a prueba» (which reads the test) does not count the test', async () => {
    const { api, sent, read } = spyApi();
    const { client } = openApp(ARTICLE, { api });
    await screen.findByRole('heading', { level: 1, name: 'Traducción' });
    await waitFor(() => expect(read).toContain(`quiz:${QUIZ.id}`));
    await settle(client);
    expect(sent).toEqual([{ kind: 'note', id: '11-traduccion' }]);
  });

  it('the home page counts nothing', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp('/home', { api, study: fullAnkiStudy() });
    await screen.findByRole('heading', { name: 'Hola, Ana' });
    await settle(client);
    expect(sent).toEqual([]);
  });

  it('a deck’s page counts the deck once', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp(DECK_PATH, { api, study: fullAnkiStudy() });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    await settle(client);
    // A deck inside a week redirects to its assessment's page, which is the deck counted.
    expect(sent).toEqual([{ kind: 'deck', id: '4' }]);
  });

  it('studying a deck counts it once', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp(`${DECK_PATH}/study`, { api, study: fullAnkiStudy() });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    await settle(client);
    expect(sent).toEqual([{ kind: 'deck', id: '20' }]);
  });

  it('from the home page, «Estudiar» counts the deck (the home page did not read it)', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp('/home', { api, study: fullAnkiStudy() });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    await userEvent.click(await within(today).findByRole('link', { name: /^Estudiar/ }));
    await screen.findByRole('button', { name: 'Mostrar respuesta' });
    await settle(client);
    expect(sent).toEqual([{ kind: 'deck', id: '3' }]);
  });

  it('a deck’s page, then its study and back: the same open (10 minutes); another deck counts', async () => {
    const { api, sent } = spyApi();
    const { router, client } = openApp(DECK_PATH, { api, study: fullAnkiStudy() });
    await waitFor(() => expect(sent).toEqual([{ kind: 'deck', id: '4' }]));
    const deckPage = router.state.location.pathname;
    await router.navigate(`${deckPage}/study`);
    await screen.findByRole('button', { name: 'Mostrar respuesta' });
    await router.navigate(-1);
    await waitFor(() => expect(router.state.location.pathname).toBe(deckPage));
    await settle(client);
    expect(sent).toEqual([{ kind: 'deck', id: '4' }]);
    await router.navigate(`${DECK_PATH}/study`);
    await screen.findByRole('button', { name: 'Mostrar respuesta' });
    await settle(client);
    expect(sent).toEqual([
      { kind: 'deck', id: '4' },
      { kind: 'deck', id: '20' },
    ]);
  });

  it('a test’s cover counts the test once', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp('/semesters/2/courses/biologia-celular/tests/certamen-2/practica', {
      api,
    });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    await settle(client);
    expect(sent).toEqual([{ kind: 'quiz', id: QUIZ.id }]);
  });

  it('a search typed letter by letter counts once, when a result is opened, and the same search again does not', async () => {
    const { api, sent } = spyApi();
    const { router } = renderApp('/home', { api });
    await screen.findByRole('heading', { name: 'Hola, Ana' });
    await userEvent.keyboard('{Meta>}k{/Meta}');
    const box = await screen.findByRole('combobox', { name: 'Buscar en la página' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      for (const letter of 'subunid') {
        await userEvent.type(box, letter);
        // Past the debounce, so each prefix is searched.
        await act(() => vi.advanceTimersByTimeAsync(260));
      }
    } finally {
      vi.useRealTimers();
    }
    expect(await screen.findByText('subunidades')).toBeInTheDocument();
    expect(sent).toEqual([]);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toMatch(/11-traduccion$/));
    const searches = () => sent.filter((s) => s.kind === 'search');
    expect(searches()).toEqual([{ kind: 'search', from: 'home' }]);
    await userEvent.keyboard('{Meta>}k{/Meta}');
    await userEvent.type(
      await screen.findByRole('combobox', { name: 'Buscar en la página' }),
      'subunid',
    );
    expect(await screen.findByText('subunidades')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    // The count goes out with the key, before the palette closes.
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
    expect(searches()).toEqual([{ kind: 'search', from: 'home' }]);
  });

  it('the results page counts on Enter or a result, not while typing', async () => {
    const { api, sent } = spyApi();
    const { client } = openApp('/search', { api });
    const box = await screen.findByRole('searchbox', { name: 'Buscar en todos los apuntes' });
    await userEvent.type(box, 'ribosomas');
    expect(await screen.findByText('1 sección en 1 apunte')).toBeInTheDocument();
    await settle(client);
    expect(sent).toEqual([]);
    await userEvent.click(screen.getByRole('link', { name: 'Traducción' }));
    // Opening the note counts too, on its own; the search counts once, when the result is chosen.
    expect(sent.filter((e) => e.kind === 'search')).toEqual([{ kind: 'search', from: 'search' }]);
  });

  it('counts clicks on study start, final review, and atlas search links', async () => {
    const { api, all } = spyApi();
    const study = fullAnkiStudy();
    const assessment = '/semesters/1/courses/anatomia-1/anki/certamen-1';

    const first = openApp(assessment, { api, study });
    const panel = await screen.findByRole('region', { name: 'Estudiar' });
    const startLink = await within(panel).findByRole('link', { name: 'Estudiar' });
    await userEvent.click(startLink);
    expect(all).toContainEqual({ kind: 'click', action: 'study.start' });
    first.unmount();

    const studying = openApp(`${DECK_PATH}/study`, { api, study });
    await userEvent.click(await screen.findByRole('button', { name: 'Mostrar respuesta' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Bien/ }));
    await settle(studying.client);
    studying.unmount();

    const second = openApp(assessment, { api, study });
    const review = await screen.findByRole('link', { name: 'Repaso final' });
    await userEvent.click(review);
    expect(all).toContainEqual({ kind: 'click', action: 'study.final_review' });
    second.unmount();

    const third = openApp('/search', { api });
    const box = await screen.findByRole('searchbox', { name: 'Buscar en todos los apuntes' });
    await userEvent.type(box, 'ribosomas');
    const atlas = await screen.findByRole('link', {
      name: /Buscar «ribosomas» en Atlas anatomía/i,
    });
    await userEvent.click(atlas);
    expect(all).toContainEqual({ kind: 'click', action: 'search.atlas' });
    third.unmount();

    api.search = async (query) => ({ query, results: [] });
    const empty = openApp('/search', { api });
    const emptyBox = await screen.findByRole('searchbox', { name: 'Buscar en todos los apuntes' });
    await userEvent.type(emptyBox, 'xyzsinresultados');
    const emptyAtlas = await screen.findByRole('link', {
      name: /Buscar «xyzsinresultados» en Atlas anatomía/i,
    });
    await userEvent.click(emptyAtlas);
    expect(all).toContainEqual({ kind: 'friction', issue: 'empty_search', page: '/search' });
    empty.unmount();
  });
});

describe('a search, without the page', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('less than two letters is not a search; spaces and case do not make another one', () => {
    const { api, sent } = spyApi();
    countSearch(api, ' a ', 'home');
    expect(sent).toEqual([]);
    countSearch(api, 'Núcleo  Celular', 'home');
    countSearch(api, ' núcleo celular', 'search');
    expect(sent).toEqual([{ kind: 'search', from: 'home' }]);
  });

  it('the same search counts again after 10 minutes, not before', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { api, sent } = spyApi();
    countSearch(api, 'riñón', 'home');
    vi.advanceTimersByTime(10 * 60_000 - 1);
    countSearch(api, 'riñón', 'home');
    vi.advanceTimersByTime(1);
    countSearch(api, 'riñón', 'home');
    expect(sent).toHaveLength(2);
  });

  it('a count that fails, at once or later, does nothing', async () => {
    const later = fakeApi({ usageOpen: async () => Promise.reject(new Error('offline')) });
    const atOnce = fakeApi({
      usageOpen: () => {
        throw new Error('offline');
      },
    });
    expect(() => countSearch(later, 'uno', 'home')).not.toThrow();
    expect(() => countSearch(atOnce, 'dos', 'home')).not.toThrow();
    // A rejection nobody handles is reported once what is queued has run.
    await nextTurn();
  });

  it('sends clicks, funnels and throttled friction, and skips all of them with saveData on', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { api, all } = spyApi();
    countClick(api, 'study.start');
    countFunnel(api, 'study.open');
    countFriction(api, 'empty_search', '/search');
    countFriction(api, 'empty_search', '/search');
    vi.advanceTimersByTime(60_000);
    countFriction(api, 'empty_search', '/search');
    expect(all).toEqual([
      { kind: 'click', action: 'study.start' },
      { kind: 'funnel', step: 'study.open' },
      { kind: 'friction', issue: 'empty_search', page: '/search' },
      { kind: 'friction', issue: 'empty_search', page: '/search' },
    ]);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });
    countClick(api, 'study.start');
    countFunnel(api, 'study.done');
    countFriction(api, 'not_found', '/missing');
    expect(all).toHaveLength(4);
    Reflect.deleteProperty(navigator, 'connection');
  });
});
