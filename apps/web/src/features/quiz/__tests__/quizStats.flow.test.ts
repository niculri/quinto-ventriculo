// Tests of a test's statistics page: no rounds yet, a round played, its figures and the ones missed most, the tabs,
// the address, a test of one tab with weeks, and what fails to load.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Catalog, QuizDetail } from '@qv/schema';
import { ApiRequestError } from '../../../shared/lib/api';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { QUIZ } from '../../../test/fixtures/quiz';
import { WEEKS_DETAIL, WEEKS_SECTION } from '../../../test/fixtures/quizWeeks';
import { renderApp } from '../../../test/render';
import { localQuizRepository } from '../api/repository';
import type { QuizRepository } from '../api/repository';

const BASE = '/semesters/2/courses/biologia-celular/tests/certamen-2/practica';

const option = (name: RegExp) =>
  within(screen.getByRole('list', { name: 'Alternativas' })).getByRole('button', { name });

describe('a test’s statistics', () => {
  it('without rounds in a tab, says what it will show, with a link to the test', async () => {
    renderApp(`${BASE}/stats?section=nuevas`);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Estadísticas');
    expect(screen.getByText('Cuenta solo tu primer intento de cada pregunta.')).toBeInTheDocument();
    expect(await screen.findByText('Todavía no haces rondas en esta pestaña')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al test' })).toHaveAttribute(
      'href',
      `${BASE}/nuevas`,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Ruta' });
    expect(within(crumbs).getByRole('link', { name: 'Tests' })).toHaveAttribute('href', BASE);
  });

  it('a round played: its results lead here, with the figures, the ones missed and a round of them', async () => {
    const user = userEvent.setup();
    const quiz = localQuizRepository(null);
    const { router } = renderApp(`${BASE}/pautas`, { quiz });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await user.click(await screen.findByRole('button', { name: /Splicing alternativo/ }));
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByRole('heading', { level: 2, name: '¿Dónde se une TBP?' });
    await user.click(option(/Al ribosoma/));
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByRole('heading', { level: 2, name: '¿Qué es la lámina?' });
    await user.click(option(/Microtúbulos/));
    await user.click(screen.getByRole('button', { name: 'Ver resultado' }));

    await user.click(await screen.findByRole('link', { name: 'Estadísticas' }));
    await waitFor(() =>
      expect(router.state.location.pathname + router.state.location.search).toBe(
        `${BASE}/stats?section=pautas`,
      ),
    );
    const figures = await screen.findByRole('region', { name: 'Tus resultados' });
    expect(figures).toHaveTextContent(
      'Rondas terminadas1Preguntas respondidas3Buenas—Desde 10 respondidas',
    );
    expect(screen.getByText('Preguntas vistas: 3 de 3').parentElement).toHaveTextContent(
      'Preguntas vistas: 3 de 3 · ya las respondiste todas',
    );
    expect(screen.queryByRole('button', { name: /que no has visto/ })).toBeNull();
    // Under 10 first attempts, each group says only how many.
    const groups = screen.getByRole('heading', { name: 'Por grupo' }).parentElement!;
    expect(
      within(groups)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Transcripción2 respondidas', 'Núcleo1 respondida']);
    const hardest = screen.getByRole('heading', { name: 'Las que más fallas' }).parentElement!;
    expect(
      within(hardest)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '¿Dónde se une TBP?Transcripción, pregunta 21 mala de 1',
      '¿Qué es la lámina?Núcleo, pregunta 11 mala de 1',
    ]);
    const rounds = screen.getByRole('heading', { name: 'Tus rondas' }).parentElement!;
    expect(within(rounds).getByRole('listitem')).toHaveTextContent(
      'Ronda nueva · 3 preguntas1 de 3 buenas · Terminada',
    );

    await user.click(screen.getByRole('button', { name: 'Practicar estas 2' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`${BASE}/pautas`));
    expect(
      await screen.findByRole('heading', { level: 2, name: '¿Dónde se une TBP?' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Pregunta actual')).toHaveTextContent('1 / 2');
  });

  it('another tab keeps the page, and its address says which', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(`${BASE}/stats`);
    const tabs = await screen.findByRole('tablist', { name: 'Secciones del test' });
    expect(within(tabs).getByRole('tab', { name: /Pautas/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(within(tabs).getByRole('tab', { name: /Preguntas nuevas/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?section=nuevas'));
    expect(within(tabs).getByRole('tab', { name: /Preguntas nuevas/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('a test not in the catalog is not found, and another semester goes to its own address', async () => {
    renderApp('/semesters/2/courses/biologia-celular/tests/certamen-2/no-existe/stats');
    expect(await screen.findByText(/No encontr/)).toBeInTheDocument();
    const { router } = renderApp(
      '/semesters/1/courses/biologia-celular/tests/certamen-2/practica/stats',
    );
    await waitFor(() => expect(router.state.location.pathname).toBe(`${BASE}/stats`));
  });
});

/** The test with a single tab whose questions have a week, in an assessment with another test. */
const WEEKS_QUIZ: QuizDetail = { ...QUIZ, sections: [WEEKS_SECTION] };
function withTwoTests(): Catalog {
  const c = structuredClone(CATALOG);
  const a = c.semesters[1]!.courses[0]!.assessments[0]!;
  a.quizzes = [a.quizzes[0]!, { ...a.quizzes[0]!, id: 'otro', slug: 'otro', title: 'Otro test' }];
  return c;
}
const weeksApi = () =>
  fakeApi({
    catalog: async () => withTwoTests(),
    quiz: async () => WEEKS_QUIZ,
    quizSection: async () => ({ ...WEEKS_DETAIL, quizId: QUIZ.id }),
  });

describe('a test of one tab with weeks, beside another test', () => {
  it('no tabs, the crumbs through «Tests», and the test without a tab in its link', async () => {
    renderApp(`${BASE}/stats`, { api: weeksApi() });
    expect(await screen.findByText('Todavía no haces rondas de este test')).toBeInTheDocument();
    expect(screen.getByText(/por grupo y por semana/)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ir al test' })).toHaveAttribute('href', BASE);
    const crumbs = within(screen.getByRole('navigation', { name: 'Ruta' }));
    expect(crumbs.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Inicio',
      '2° Semestre',
      'Biología celular',
      'Certamen 2',
      'Tests',
      'Práctica de Biocel',
      'Estadísticas',
    ]);
    expect(crumbs.getByRole('link', { name: 'Práctica de Biocel' })).toHaveAttribute('href', BASE);
  });
});

describe('what fails to load', () => {
  it('the test: says so, and «Reintentar» reads it again', async () => {
    const user = userEvent.setup();
    let calls = 0;
    const api = fakeApi({
      quiz: async () => {
        if (++calls === 1) throw new ApiRequestError(500, 'internal', 'Algo falló.');
        return QUIZ;
      },
    });
    renderApp(`${BASE}/stats`, { api });
    expect(await screen.findByText('No se pudo cargar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('tablist', { name: 'Secciones del test' })).toBeInTheDocument();
  });

  it('what the student did: the page stays, the tab says so, and «Reintentar» reads it again', async () => {
    const user = userEvent.setup();
    const inner = localQuizRepository(null);
    let calls = 0;
    const quiz: QuizRepository = {
      ...inner,
      questionStatus: async (id) => {
        if (++calls === 1) throw new Error('No se pudo leer tus preguntas (caída).');
        return inner.questionStatus(id);
      },
    };
    renderApp(`${BASE}/stats?section=pautas`, { quiz });
    expect(await screen.findByText('No se pudo cargar')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Estadísticas');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Todavía no haces rondas en esta pestaña')).toBeInTheDocument();
  });

  it('a test outside the assessment the catalog lists it in is not found', async () => {
    renderApp(`${BASE}/stats`, {
      api: fakeApi({ quiz: async () => ({ ...QUIZ, assessmentId: 'biologia-celular/otro' }) }),
    });
    expect(await screen.findByText(/No encontr/)).toBeInTheDocument();
  });
});
