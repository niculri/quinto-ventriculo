// The gymkana's «Estadísticas» page: before any round, with rounds (figures, priorities, regions, the stations missed
// most and a round of them, the rounds), when the history cannot be read; and what a priority means.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaRound } from '@qv/gymkana';
import type { PastAnswer, PastRound } from '@qv/schema/user';
import { GYM_CA, GYM_INDEX, GYM_PAGE, GYM_WRITE, gymkanaApi } from '../../../test/fixtures/gymkana';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { renderApp } from '../../../test/render';
import { HISTORY_ANSWERS, localQuizRepository } from '../../quiz/api/repository';
import type { QuizHistory, QuizRepository } from '../../quiz/api/repository';

const RESULTS = `${GYM_PAGE}/stats`;

const round = (i: number, over: Partial<PastRound> = {}): PastRound => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  origin: 'cover',
  questionCount: 2,
  answered: 2,
  correct: 1,
  status: 'finished',
  startedAt: `2026-11-${String(10 + (i % 15)).padStart(2, '0')}T13:00:00.000Z`,
  finishedAt: null,
  ...over,
});
const given = (r: PastRound, position: number, questionId: string, correct: boolean) =>
  ({
    roundId: r.id,
    questionId,
    position,
    correct,
    answeredAt: r.startedAt,
    questionVersion: null,
  }) satisfies PastAnswer;

function withHistory(history: () => Promise<QuizHistory>): QuizRepository {
  return { ...localQuizRepository(null), history };
}

beforeEach(() => vi.spyOn(Math, 'random').mockReturnValue(0.999));
afterEach(() => vi.restoreAllMocks());

describe('the statistics page', () => {
  it('before any round: what it will show and the way to «Modo CA», with nothing of the cards', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(RESULTS, { api: gymkanaApi(), study: fullAnkiStudy() });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Estadísticas del Modo CA' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Ruta' })).getByRole('link', {
        name: 'Gymkana',
      }),
    ).toHaveAttribute('href', GYM_PAGE);
    expect(
      await screen.findByRole('heading', { name: 'Todavía no haces rondas del Modo CA' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/como tarjetas/)).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Ir al Modo CA' }));
    await waitFor(() => expect(router.state.location.search).toBe('?modo=ca'));
    expect(router.state.location.pathname).toBe(GYM_PAGE);
    expect(await screen.findByRole('button', { name: 'Comenzar' })).toBeInTheDocument();
  });

  it('with rounds: the figures, by priority and region, the hardest and the rounds', async () => {
    const user = userEvent.setup();
    const first = round(1, { answered: 2, correct: 1 });
    const half = round(2, { status: 'active', answered: 1, correct: 0, questionCount: 3 });
    const older = Array.from({ length: 11 }, (_, i) => round(3 + i, { answered: 1, correct: 1 }));
    const answers = [
      given(first, 0, 'T-PR-G2-1', true),
      given(first, 1, 'T-PR-G2-3', false),
      given(half, 0, 'T-PR-G2-3', false),
      given(half, 1, 'T-PR-G2-2', false),
      // The rest are of stations the gymkana no longer has, up to the limit read.
      ...Array.from({ length: HISTORY_ANSWERS - 4 }, (_, i) => given(first, 2 + i, 'T-X', true)),
    ];
    renderApp(RESULTS, {
      api: gymkanaApi(),
      quiz: withHistory(async () => ({ rounds: [half, first, ...older], answers })),
    });
    const figures = await screen.findByRole('region', { name: 'Tus resultados en el Modo CA' });
    expect(within(figures).getByText('Rondas terminadas').nextSibling).toHaveTextContent('12');
    expect(within(figures).getByText('Estaciones respondidas').nextSibling).toHaveTextContent('14');
    expect(within(figures).getByText('Buenas').nextSibling).toHaveTextContent('86 %');
    expect(figures).toHaveTextContent(
      'Por prioridad, por región y en las que más fallas se cuentan tus últimas 1.000 respuestas.',
    );
    expect(figures).not.toHaveTextContent('Se cuentan tus últimas');

    const priority = screen.getByRole('heading', { name: 'Por prioridad' }).closest('section')!;
    expect(priority).toHaveTextContent('Prioridad 11 de 2 · 50 %');
    expect(priority).toHaveTextContent('Prioridad 30 de 2 · 0 %');
    const region = screen.getByRole('heading', { name: 'Por región' }).closest('section')!;
    expect(region).toHaveTextContent('Cuello0 de 3 · 0 %');

    const hardest = screen.getByRole('heading', { name: 'Las que más fallas' }).closest('section')!;
    expect(within(hardest).getAllByRole('listitem')).toHaveLength(2);
    expect(hardest).toHaveTextContent(
      'Glándula parótidaCuello2 malas de 2Arteria carótida internaCuello1 mala de 1',
    );
    expect(within(hardest).getByRole('button')).toHaveTextContent('Hacer una ronda con estas 2');

    const list = screen.getByRole('heading', { name: 'Tus rondas' }).closest('section')!;
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      '0 de 1 buenas · A medias: 1 de 3',
    );
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('1 de 2 buenas · Terminada');
    expect(within(list).getAllByRole('listitem')[2]).toHaveTextContent('1 de 1 buenas · Terminada');
    await user.click(screen.getByRole('button', { name: 'Ver más rondas' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(13);
    expect(screen.queryByRole('button', { name: 'Ver más rondas' })).toBeNull();
    expect(screen.queryByText('La ronda a medias se descarta.')).toBeNull();
  });

  it('a round of the hardest replaces the one half done and starts with them', async () => {
    const user = userEvent.setup();
    const inner = localQuizRepository(null);
    const r = round(1, { answered: 1, correct: 0 });
    const quiz: QuizRepository = {
      ...inner,
      history: async () => ({ rounds: [r], answers: [given(r, 0, 'T-PR-G2-2', false)] }),
    };
    const half: CaRound = {
      version: 1,
      id: 'half',
      origin: 'cover',
      startedAt: '2026-11-20T10:00:00.000Z',
      stations: ['gym-1:0', 'gym-3:0'],
      results: [null, null],
      index: 0,
      seconds: 0,
      correction: 'instant',
      finished: false,
    };
    await inner.save({ quizId: 'gymkana-32', sectionId: 'write', round: half });
    // Its station without a region says none.
    const api = gymkanaApi({
      cardIndex: async () => ({
        ...GYM_INDEX,
        notes: GYM_INDEX.notes.map((n) => (n.guid === 'gym-2' ? { ...n, tags: ['modelo'] } : n)),
      }),
    });
    const { router } = renderApp(RESULTS, { api, quiz });
    expect(await screen.findByText('La ronda a medias se descarta.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Las que más fallas' }).closest('section'),
    ).toHaveTextContent('Arteria carótida interna1 mala de 1');
    await user.click(screen.getByRole('button', { name: 'Hacer una ronda con esta' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(GYM_WRITE));
    expect(await screen.findByText('Estación 1 de 1')).toBeInTheDocument();
  });

  it('with one priority, no regions and nothing missed: the figures and the rounds', async () => {
    const r = round(1, { answered: 1, correct: 1 });
    renderApp(RESULTS, {
      api: gymkanaApi({
        cardIndex: async () => ({
          ...GYM_INDEX,
          notes: GYM_INDEX.notes.map((n) => ({ ...n, fields: [...n.fields.slice(0, 3), '1'] })),
          gymkanas: [],
        }),
      }),
      quiz: withHistory(async () => ({ rounds: [r], answers: [given(r, 0, 'T-PR-G2-1', true)] })),
    });
    expect(await screen.findByRole('heading', { name: 'Tus rondas' })).toBeInTheDocument();
    expect(screen.getByText('Buenas').nextSibling).toHaveTextContent('100 %');
    for (const name of ['Por prioridad', 'Por región', 'Las que más fallas']) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
  });

  it('a verdict turned around in a round before the last counts as the student left it', async () => {
    const user = userEvent.setup();
    const quiz = localQuizRepository(null);
    const answer = async (text: string) => {
      const box = await screen.findByRole('textbox', { name: 'Tu respuesta' });
      if (text) await user.type(box, text);
      await user.click(screen.getByRole('button', { name: 'Responder' }));
    };
    const round = renderApp(GYM_CA, { api: gymkanaApi(), quiz });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await answer('recto medial');
    await user.click(await screen.findByRole('button', { name: 'Contarla como buena' }));
    await user.click(screen.getByRole('button', { name: 'Siguiente estación' }));
    await answer('carótida externa');
    await user.click(await screen.findByRole('button', { name: 'Ver el resultado' }));
    await user.click(await screen.findByRole('button', { name: 'Repetir la mala' }));
    await answer('');
    expect(await screen.findByText('sin respuesta')).toBeInTheDocument();
    round.unmount();

    renderApp(RESULTS, { api: gymkanaApi(), quiz });
    const figures = await screen.findByRole('region', { name: 'Tus resultados en el Modo CA' });
    expect(within(figures).getByText('Estaciones respondidas').nextSibling).toHaveTextContent('3');
    expect(within(figures).getByText('Buenas').nextSibling).toHaveTextContent('33 %');
    const priority = screen.getByRole('heading', { name: 'Por prioridad' }).closest('section')!;
    expect(priority).toHaveTextContent('Prioridad 11 de 3 · 33 %');
    const hardest = screen.getByRole('heading', { name: 'Las que más fallas' }).closest('section')!;
    expect(hardest).toHaveTextContent('Arteria carótida internaCuello2 malas de 2');
    expect(hardest).not.toHaveTextContent('Músculo recto lateral');
    const list = screen.getByRole('heading', { name: 'Tus rondas' }).closest('section')!;
    expect(within(list).getAllByRole('listitem').at(-1)).toHaveTextContent('1 de 2 buenas');
  });

  it('says when the rounds cannot be read, and reads them again', async () => {
    const user = userEvent.setup();
    let fail = true;
    renderApp(RESULTS, {
      api: gymkanaApi(),
      quiz: withHistory(async () => {
        if (fail) throw new Error('red');
        return { rounds: [], answers: [] };
      }),
    });
    const retry = await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ });
    fail = false;
    await user.click(retry);
    expect(
      await screen.findByRole('heading', { name: 'Todavía no haces rondas del Modo CA' }),
    ).toBeInTheDocument();
  });
});

describe('what a priority means', () => {
  it('is folded under the count, and says what each one is and what to do with them', async () => {
    renderApp(GYM_PAGE, { api: gymkanaApi() });
    const summary = await screen.findByText('¿Qué es la prioridad?');
    const details = summary.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    expect(details).toHaveTextContent('Prioridad 1Lo que pide la guía del TP');
    expect(details).toHaveTextContent('si tienes poco tiempo, parte por ella');
  });
});

describe('the way to the statistics page and its failures', () => {
  it('opens from the «Modo CA» panel', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(`${GYM_PAGE}?modo=ca`, { api: gymkanaApi() });
    await user.click(await screen.findByRole('link', { name: 'Estadísticas' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(RESULTS));
  });

  it('shows an error of the catalog or of the stations, is not found without a gymkana, and goes to its semester', async () => {
    const broken = renderApp(RESULTS, {
      api: gymkanaApi({ catalog: async () => Promise.reject(new Error('red')) }),
    });
    await userEvent.click(
      await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ }),
    );
    broken.unmount();
    const noStations = renderApp(RESULTS, {
      api: gymkanaApi({ cardIndex: async () => Promise.reject(new Error('red')) }),
    });
    expect(
      await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ }),
    ).toBeInTheDocument();
    noStations.unmount();
    const missing = renderApp(
      '/semesters/2/courses/anatomia-2/assessments/certamen-9/gymkana/stats',
      { api: gymkanaApi() },
    );
    expect(
      await screen.findByRole('heading', { name: 'Esta página no aparece ni en el Netter' }),
    ).toBeInTheDocument();
    missing.unmount();
    const { router } = renderApp(
      '/semesters/3/courses/anatomia-2/assessments/certamen-2/gymkana/stats',
      { api: gymkanaApi() },
    );
    await waitFor(() => expect(router.state.location.pathname).toBe(RESULTS));
  });
});
