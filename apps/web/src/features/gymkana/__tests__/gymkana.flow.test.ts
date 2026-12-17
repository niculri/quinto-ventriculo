// The gymkana in the site: its card on the course's page and in the menu, its page (Anki and the writing mode's
// choices), a round written, corrected, turned around, reloaded and repeated, and what it never touches.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../../../shared/lib/api';
import { fakeApi } from '../../../test/fakes/api';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import {
  GYM_CATALOG,
  GYM_DECK,
  GYM_INDEX,
  GYM_CA,
  GYM_PAGE,
  GYM_WRITE,
  gymkanaApi,
} from '../../../test/fixtures/gymkana';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../../admin/api/repository';
import { localStudyRepository } from '../../progress/api/repository';
import { pageHides } from '../../../test/pageHides';
import { StepRefusedError, answersOf, localQuizRepository } from '../../quiz/api/repository';
import type { QuizRepository, QuizStep } from '../../quiz/api/repository';

function recording() {
  const inner = localQuizRepository(null);
  const steps: QuizStep[] = [];
  const repo: QuizRepository = {
    load: inner.load,
    owner: inner.owner,
    openRounds: inner.openRounds,
    history: inner.history,
    questionStatus: inner.questionStatus,
    save: async (s) => {
      steps.push(structuredClone(s));
      await inner.save(s);
    },
  };
  return { repo, steps };
}

const answer = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  const box = await screen.findByRole('textbox', { name: 'Tu respuesta' });
  if (text) await user.type(box, text);
  await user.click(screen.getByRole('button', { name: 'Responder' }));
};

beforeEach(() => {
  // No shuffle: the stations go in the order of the index.
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
});
afterEach(() => vi.restoreAllMocks());

describe('where the gymkana is', () => {
  it('has its card on the course’s page and its link in the menu', async () => {
    renderApp('/semesters/2/courses/anatomia-2', { api: gymkanaApi() });
    const card = await screen.findByRole('link', { name: /^Gymkana.*3 estaciones/ });
    expect(card).toHaveAttribute('href', GYM_PAGE);
    const menu = screen.getAllByRole('navigation', { name: 'Menú del sitio' })[0]!;
    expect(within(menu).getByRole('link', { name: 'Gymkana' })).toHaveAttribute('href', GYM_PAGE);
  });
});

describe('the gymkana’s page', () => {
  it('studies its deck: «Estudiar» turns it on, goes to study it and leaves the notice to undo that', async () => {
    const user = userEvent.setup();
    const study = fullAnkiStudy();
    const { router } = renderApp(GYM_PAGE, { api: gymkanaApi(), study });
    expect(await screen.findByText('3 estaciones · 2 son de prioridad 1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Gymkana');
    // Not the writing mode's filters: only the regions and sources its new cards come from.
    expect(screen.queryByRole('switch', { name: 'Prioridad 1' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Estaciones por ronda' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver las estaciones' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana/cards?from=gymkana',
    );
    expect(screen.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana/stats?from=gymkana',
    );
    // Off: today is what it gives once turned on, and «Estudiar» turns it on.
    const today = screen.getByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent(/Hoy: 3 nuevas/));
    expect(within(today).getByText('Sin activar: al estudiar se activa.')).not.toHaveClass(
      'invisible',
    );
    const start = screen.getByRole('button', { name: 'Estudiar' });
    await waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    await waitFor(() =>
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
        '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana/study?from=gymkana',
      ),
    );
    expect((await study.deckActivations()).find((a) => a.deckId === GYM_DECK)?.active).toBe(true);

    // Back on the gymkana: it is on, «Estudiar» only goes, and the notice undoes it.
    await act(() => router.navigate(GYM_PAGE));
    expect(await screen.findByText('Se activó «Gymkana»')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Estudiar' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana/study?from=gymkana',
    );
    expect(screen.getByText('Sin activar: al estudiar se activa.')).toHaveClass('invisible');
    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.queryByText('Se activó «Gymkana»')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Estudiar' })).toBeInTheDocument();
    expect((await study.deckActivations()).find((a) => a.deckId === GYM_DECK)?.active).toBe(false);
  });

  it('offers the writing mode’s filters and its statistics on its own tab', async () => {
    const user = userEvent.setup();
    renderApp(GYM_PAGE, { api: gymkanaApi(), study: fullAnkiStudy() });
    await user.click(await screen.findByRole('tab', { name: /Modo CA/ }));
    expect(screen.queryByRole('group', { name: 'Hoy en la gymkana' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
      'href',
      `${GYM_PAGE}/stats`,
    );
    expect(screen.getByText('2 estaciones elegidas')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Prioridad 3' }));
    expect(screen.getByText('3 estaciones elegidas')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Cuello' }));
    expect(screen.getByText('1 estación elegida')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Atlas' }));
    expect(screen.getByText('Elige al menos una estación.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: 'Atlas' }));
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeEnabled();

    await user.click(screen.getByRole('tab', { name: /Modo Anki/ }));
    expect(screen.getByRole('group', { name: 'Hoy en la gymkana' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Comenzar' })).toBeNull();
  });

  it('off, today promises what studying it gives: the assessment’s new cards a day, in the simple mode', async () => {
    const user = userEvent.setup();
    const study = localStudyRepository(null, { welcomeSeen: true });
    await study.saveAssessmentSetting({ deckId: '31', newPerDay: 2 });
    renderApp(GYM_PAGE, { api: gymkanaApi(), study });
    const today = await screen.findByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent(/Hoy: 2 nuevas/));
    await user.click(screen.getByRole('button', { name: 'Estudiar' }));
    expect(await screen.findByText(/^2 para hoy/)).toBeInTheDocument();
  });

  it('in the admin mode, a gymkana only the draft has says when today will count', async () => {
    window.localStorage.setItem('qv-admin-mode', 'admin');
    const draft = gymkanaApi();
    const students = fakeApi();
    const adminApi = gymkanaApi({
      catalog: async (signal, options) =>
        options?.published ? students.catalog(signal) : { ...GYM_CATALOG, adminOnly: {} },
      deck: async (id, signal, options) => {
        if (options?.published && id === GYM_DECK) {
          throw new ApiRequestError(404, 'not_found', 'No está publicado.');
        }
        return draft.deck(id, signal);
      },
    });
    renderApp(GYM_PAGE, {
      admin: localAdminRepository({ admin: true }),
      adminApi,
      study: fullAnkiStudy(),
    });
    const today = await screen.findByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() =>
      expect(today).toHaveTextContent('Hoy: aparece cuando publiques la gymkana'),
    );
    window.localStorage.removeItem('qv-admin-mode');
  });

  it('when today cannot be read (its deck or its cards), says so instead of waiting', async () => {
    const api = gymkanaApi();
    const noDeck = renderApp(GYM_PAGE, {
      api: { ...api, deck: async () => Promise.reject(new Error('red')) },
      study: fullAnkiStudy(),
    });
    const today = await screen.findByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent('Hoy: no se pudo cargar'));
    expect(screen.getByRole('button', { name: 'Estudiar' })).toBeEnabled();
    noDeck.unmount();
    const study = fullAnkiStudy();
    study.cards = async () => Promise.reject(new Error('red'));
    renderApp(GYM_PAGE, { api: gymkanaApi(), study });
    expect(await screen.findByRole('group', { name: 'Hoy en la gymkana' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('group', { name: 'Hoy en la gymkana' })).toHaveTextContent(
        'Hoy: no se pudo cargar',
      ),
    );
  });

  it('says when it could not turn the deck on, and stays', async () => {
    const user = userEvent.setup();
    const study = fullAnkiStudy();
    study.setDeckActivations = async () => {
      throw new Error('red');
    };
    const { router } = renderApp(GYM_PAGE, { api: gymkanaApi(), study });
    const start = await screen.findByRole('button', { name: 'Estudiar' });
    await waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(start).toBeEnabled();
    expect(router.state.location.pathname).toBe(GYM_PAGE);
  });

  it('without its card index, says so and tries again', async () => {
    let fail = true;
    const api = gymkanaApi();
    const cardIndex = api.cardIndex;
    const user = userEvent.setup();
    renderApp(GYM_CA, {
      api: {
        ...api,
        cardIndex: async (...a) => {
          if (fail) throw new ApiRequestError(500, 'internal', 'Falló.');
          return cardIndex(...a);
        },
      },
    });
    const retry = await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ });
    fail = false;
    await user.click(retry);
    expect(await screen.findByText(/estaciones elegidas/)).toBeInTheDocument();
  });

  it('waits for the plan before «Estudiar», and shows an error of the catalog or of the saved round', async () => {
    const study = fullAnkiStudy();
    study.deckActivations = () => new Promise(() => undefined);
    const first = renderApp(GYM_PAGE, { api: gymkanaApi(), study });
    expect(await screen.findByRole('button', { name: 'Estudiar' })).toBeDisabled();
    first.unmount();

    const broken = renderApp(GYM_CA, {
      api: gymkanaApi({ catalog: async () => Promise.reject(new Error('red')) }),
    });
    await userEvent.click(
      await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ }),
    );
    broken.unmount();

    const onePriority = renderApp(GYM_CA, {
      api: gymkanaApi({
        cardIndex: async () => ({
          ...GYM_INDEX,
          notes: GYM_INDEX.notes.map((n) => ({ ...n, fields: [...n.fields.slice(0, 3), '1'] })),
        }),
      }),
    });
    expect(await screen.findByText('3 estaciones')).toBeInTheDocument();
    onePriority.unmount();

    const user = userEvent.setup();
    const inner = localQuizRepository(null);
    let fail = true;
    renderApp(GYM_CA, {
      api: gymkanaApi(),
      quiz: {
        ...inner,
        load: async (id) => {
          if (fail) throw new Error('red');
          return inner.load(id);
        },
      },
    });
    const retry = await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ });
    fail = false;
    await user.click(retry);
    expect(await screen.findByText(/estaciones elegidas/)).toBeInTheDocument();
  });

  it('is not found without its assessment or its gymkana, and goes to its semester', async () => {
    renderApp('/semesters/2/courses/anatomia-2/assessments/certamen-9/gymkana', {
      api: gymkanaApi(),
    });
    expect(
      await screen.findByRole('heading', { name: 'Esta página no aparece ni en el Netter' }),
    ).toBeInTheDocument();
  });

  it('a wrong semester goes to the right one', async () => {
    const { router } = renderApp('/semesters/3/courses/anatomia-2/assessments/certamen-2/gymkana', {
      api: gymkanaApi(),
    });
    await waitFor(() => expect(router.state.location.pathname).toBe(GYM_PAGE));
  });
});

describe('a round of writing the name', () => {
  it('answers, turns a verdict around, keeps the round on reload and repeats the wrong ones', async () => {
    const user = userEvent.setup();
    const { repo, steps } = recording();
    const study = fullAnkiStudy();
    const first = renderApp(GYM_CA, { api: gymkanaApi(), quiz: repo, study });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await waitFor(() => expect(first.router.state.location.pathname).toBe(GYM_WRITE));

    expect(await screen.findByText('Estación 1 de 2')).toBeInTheDocument();
    await answer(user, 'm. recto lateral');
    expect(await screen.findByText(/Buena$/)).toBeInTheDocument();
    expect(screen.getByText('Es:', { exact: false })).toHaveTextContent(
      'Es: Músculo recto lateral',
    );
    await user.click(screen.getByRole('button', { name: 'Contarla como mala' }));
    expect(screen.getByText(/Mala \(la corregiste tú\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Contarla como buena' }));
    await user.click(screen.getByRole('button', { name: 'Siguiente estación' }));

    expect(await screen.findByText('Estación 2 de 2')).toBeInTheDocument();
    await answer(user, 'carótida externa');
    expect(await screen.findByText(/✗ Mala/)).toBeInTheDocument();
    await pageHides();
    await waitFor(() => expect(steps.flatMap(answersOf).some((a) => !a.correct)).toBe(true));
    first.unmount();

    // Reloading: the same round, where it was.
    const second = renderApp(GYM_WRITE, { api: gymkanaApi(), quiz: repo, study });
    expect(await screen.findByText('Estación 2 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver el resultado' }));
    expect(await screen.findByRole('heading', { name: '1 de 2 buenas' })).toBeInTheDocument();
    const rows = screen.getByRole('list', { name: 'Estaciones de la ronda' });
    expect(within(rows).getAllByRole('listitem')[0]).toHaveTextContent('Arteria carótida interna');
    expect(within(rows).getAllByRole('listitem')[1]).toHaveTextContent('corrección tuya');
    expect(within(rows).getAllByRole('listitem')[1]).toHaveTextContent('T-PR-G2-1.1');

    await user.click(screen.getByRole('button', { name: 'Repetir la mala' }));
    expect(await screen.findByText('Estación 1 de 1')).toBeInTheDocument();
    await answer(user, '');
    expect(await screen.findByText('sin respuesta')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver el resultado' }));
    expect(await screen.findByRole('heading', { name: '0 de 1 buenas' })).toBeInTheDocument();

    // Saved as a test's steps, with the answers by code (again with each verdict turned); the cards' dates, never.
    await pageHides();
    const answers = steps.flatMap(answersOf);
    expect(answers.map((a) => [a.questionId, a.correct, a.chosen])).toEqual([
      ['T-PR-G2-1', true, null],
      ['T-PR-G2-1', false, null],
      ['T-PR-G2-1', true, null],
      ['T-PR-G2-2', false, null],
      ['T-PR-G2-2', false, null],
    ]);
    expect(steps.every((s) => s.quizId === `gymkana-${GYM_DECK}` && s.sectionId === 'write')).toBe(
      true,
    );
    expect(await study.allCards()).toEqual([]);

    await user.click(screen.getByRole('link', { name: 'Otra ronda' }));
    await waitFor(() => expect(second.router.state.location.pathname).toBe(GYM_PAGE));
    expect(await screen.findByText('Tu última ronda: 0 de 1 buenas.')).toBeInTheDocument();
  });

  it('corrected at the end goes on at once; a half-done round can be resumed or dropped', async () => {
    const user = userEvent.setup();
    const { repo } = recording();
    renderApp(GYM_CA, { api: gymkanaApi(), quiz: repo });
    await user.click(await screen.findByRole('button', { name: /Corrección/ }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Al final' }));
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await answer(user, 'recto lateral');
    expect(await screen.findByText('Estación 2 de 2')).toBeInTheDocument();
    expect(screen.queryByText(/✓ 1/)).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Volver a Gymkana' }));

    expect(
      await screen.findByText('Tienes una ronda a medias: 1 de 2 estaciones.'),
    ).toBeInTheDocument();
    expect(screen.getByText('La ronda a medias se descarta.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuar' })).toHaveAttribute('href', GYM_WRITE);
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByText(/ronda a medias/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeInTheDocument();
  });

  it('with a time limit, answers what was written when the time is up', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
      renderApp(GYM_CA, { api: gymkanaApi() });
      await user.click(await screen.findByRole('button', { name: /Tiempo por estación/ }));
      await user.click(screen.getByRole('menuitemradio', { name: '15 segundos' }));
      await user.click(screen.getByRole('button', { name: /Estaciones por ronda/ }));
      await user.click(screen.getByRole('menuitemradio', { name: 'Todas' }));
      await user.click(screen.getByRole('button', { name: 'Comenzar' }));
      const bar = await screen.findByRole('progressbar', { name: 'Tiempo que queda' });
      expect(bar).toHaveAttribute('aria-valuenow', '15');
      await user.type(screen.getByRole('textbox', { name: 'Tu respuesta' }), 'recto');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      expect(bar).toHaveAttribute('aria-valuenow', '10');
      expect(bar.firstElementChild).toHaveClass('bg-brand');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(bar.firstElementChild).not.toHaveClass('bg-brand');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9_000);
      });
      expect(await screen.findByText(/Se acabó el tiempo/)).toBeInTheDocument();
      expect(screen.queryByRole('progressbar')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the writing page shows an error of the catalog, and is not found without a gymkana', async () => {
    const broken = renderApp(GYM_WRITE, {
      api: gymkanaApi({ catalog: async () => Promise.reject(new Error('red')) }),
    });
    await userEvent.click(
      await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ }),
    );
    broken.unmount();
    const missing = renderApp(
      '/semesters/2/courses/anatomia-2/assessments/certamen-9/gymkana/write',
      {
        api: gymkanaApi(),
      },
    );
    expect(
      await screen.findByRole('heading', { name: 'Esta página no aparece ni en el Netter' }),
    ).toBeInTheDocument();
    missing.unmount();
    renderApp(GYM_WRITE, {
      api: gymkanaApi({ cardIndex: async () => Promise.reject(new Error('red')) }),
    });
    expect(
      await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ }),
    ).toBeInTheDocument();
  });

  it('without a round, the writing page goes back to the gymkana', async () => {
    const { router } = renderApp(GYM_WRITE, { api: gymkanaApi() });
    await waitFor(() => expect(router.state.location.pathname).toBe(GYM_PAGE));
  });

  it('says when a step could not be saved, and saves it again', async () => {
    const user = userEvent.setup();
    const inner = localQuizRepository(null);
    let fail = true;
    const repo: QuizRepository = {
      ...inner,
      save: async (s) => {
        if (fail && answersOf(s).length) throw new Error('red');
        await inner.save(s);
      },
    };
    renderApp(GYM_CA, { api: gymkanaApi(), quiz: repo });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await answer(user, 'recto lateral');
    await pageHides();
    const alert = await screen.findByRole('alert', {}, { timeout: 5_000 });
    expect(alert).toHaveTextContent('No se pudo guardar tu ronda.');
    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('says when the database refused a step, without «Reintentar», and the next steps still save', async () => {
    const user = userEvent.setup();
    const inner = localQuizRepository(null);
    const saved: QuizStep[] = [];
    let refuse = true;
    const repo: QuizRepository = {
      ...inner,
      save: async (s) => {
        if (refuse && answersOf(s).length) {
          refuse = false;
          throw new StepRefusedError('demasiado grande');
        }
        saved.push(s);
        await inner.save(s);
      },
    };
    renderApp(GYM_CA, { api: gymkanaApi(), quiz: repo });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await answer(user, 'recto lateral');
    await pageHides();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Parte de tu ronda no se pudo guardar');
    expect(within(alert).queryByRole('button')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Siguiente estación' }));
    await answer(user, 'carótida externa');
    await pageHides();
    await waitFor(() =>
      expect(saved.flatMap(answersOf).map((a) => a.questionId)).toContain('T-PR-G2-2'),
    );
    expect(saved.flatMap(answersOf).some((a) => a.questionId === 'T-PR-G2-1')).toBe(false);
  });
});
