// Essays in a practice test: the kind on the cover, the rubric by click and by key, the score, the results, the draft
// that survives leaving the page but never reaches the database, and no time for an essay.
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { QuizDetail, QuizSectionDetail } from '@qv/schema';
import type { QuizStep } from '@qv/schema/user';
import { fakeApi } from '../../../test/fakes/api';
import { ESSAY_DETAIL, ESSAY_SECTION, QUIZ } from '../../../test/fixtures/quiz';
import { renderApp } from '../../../test/render';
import { pageHides } from '../../../test/pageHides';
import { answersOf, localQuizRepository } from '../api/repository';
import type { QuizRepository } from '../api/repository';

const URL = '/semesters/2/courses/biologia-celular/tests/certamen-2/practica/desarrollo';
const QUIZ_WITH_ESSAYS: QuizDetail = { ...QUIZ, sections: [ESSAY_SECTION] };

afterEach(() => localStorage.clear());

/** The same tab without its question with alternatives. */
const ONLY_ESSAYS: QuizSectionDetail = {
  ...ESSAY_DETAIL,
  groups: ESSAY_DETAIL.groups.map((g) => ({
    ...g,
    questions: g.questions.filter((q) => q.kind === 'essay'),
  })),
};

function open(quiz: QuizRepository = localQuizRepository(null), detail = ESSAY_DETAIL) {
  return renderApp(URL, {
    quiz,
    api: fakeApi({
      quiz: async () => QUIZ_WITH_ESSAYS,
      quizSection: async () => detail,
    }),
  });
}

/** A repository that keeps every step it saves. */
function recording() {
  const inner = localQuizRepository(null);
  const steps: QuizStep[] = [];
  const quiz: QuizRepository = {
    ...inner,
    save: async (step) => {
      steps.push(structuredClone(step));
      await inner.save(step);
    },
  };
  return { quiz, steps };
}

async function chooseEssays(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Tipo de pregunta/ }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'Desarrollo' }));
}

const switchOf = (name: RegExp) => screen.getByRole('switch', { name });

describe('the cover of a tab with essays and alternatives', () => {
  it('chooses the kind of question, and says the essays have no time while a time is chosen', async () => {
    const user = userEvent.setup();
    open();
    expect(await screen.findByText('3 preguntas elegidas')).toBeInTheDocument();
    const line = screen.getByText('Las preguntas de desarrollo no llevan tiempo.');
    expect(line).toHaveClass('invisible');
    await chooseEssays(user);
    expect(await screen.findByText('2 preguntas elegidas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tipo de pregunta/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Alternativas' }));
    expect(await screen.findByText('1 pregunta elegida')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tiempo por pregunta/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: '60 segundos' }));
    expect(screen.getByText('Las preguntas de desarrollo no llevan tiempo.')).not.toHaveClass(
      'invisible',
    );
  });
});

describe('the cover of a tab of essays alone', () => {
  it('has no time to choose, nor the line that says essays have none', async () => {
    open(localQuizRepository(null), ONLY_ESSAYS);
    expect(await screen.findByText('2 preguntas elegidas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cuáles preguntas/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tiempo por pregunta/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tipo de pregunta/ })).toBeNull();
    expect(screen.queryByText('Las preguntas de desarrollo no llevan tiempo.')).toBeNull();
  });
});

describe('answering essays', () => {
  it('writes, asks for the rubric, marks criteria, gets the score, and the wrong one comes back alone', async () => {
    const user = userEvent.setup();
    const { quiz, steps } = recording();
    open(quiz);
    await chooseEssays(user);
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));

    expect(await screen.findByText('Vale 1,5 puntos')).toHaveClass('rounded-full');
    const box = screen.getByRole('textbox', { name: 'Tu respuesta' });
    await user.type(box, 'Gasta energía');
    expect(screen.queryByRole('switch')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver pauta' }));

    expect(box).toHaveValue('Gasta energía');
    expect(box).toHaveAttribute('readonly');
    expect(screen.getByText('Usa energía para mover iones contra su gradiente…')).toBeVisible();
    const parts = screen.getAllByRole('group', { name: /^[ab]\)$/ });
    expect(parts.map((p) => within(p).getAllByRole('switch').length)).toEqual([2, 3]);
    expect(screen.getByText('Marcaste 0 de 1,5 puntos')).toBeInTheDocument();
    await user.click(switchOf(/^1\. Dice que gasta energía/));
    await user.keyboard('3');
    expect(switchOf(/^3\. Propone una medición/)).toBeChecked();
    expect(screen.getByText('Marcaste 0,45 de 1,5 puntos')).toBeInTheDocument();
    await user.keyboard('3');
    expect(switchOf(/^3\./)).not.toBeChecked();
    await user.click(switchOf(/^2\./));
    expect(steps.flatMap(answersOf)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Listo' }));

    expect(screen.getByRole('status')).toHaveTextContent('Sacaste 0,4 de 1,5 (27 %)');
    expect(switchOf(/^1\./)).toBeDisabled();
    expect(screen.getByText('Idea clave: transporte activo.')).toBeInTheDocument();
    await pageHides();
    expect(steps.flatMap(answersOf)[0]).toMatchObject({
      questionId: 'E-01',
      chosen: null,
      correct: false,
      criteria: ['a-def', 'a-grad'],
      score: 0.4,
    });
    // What was written never goes with a step.
    expect(JSON.stringify(steps)).not.toContain('Gasta energía');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    await screen.findByText('Vale 1 punto');
    await user.keyboard(' ');
    await user.keyboard('12');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Sacaste 1 de 1 (100 %)');
    await user.keyboard('{Enter}');

    await screen.findByRole('heading', { level: 1 });
    expect(
      screen.getByText('En las de desarrollo sacaste 1,4 de 2,5 puntos (buena desde el 60 %).'),
    ).toBeInTheDocument();
    expect(screen.getByText('Tu puntaje')).toBeInTheDocument();
    expect(screen.getByText('Sacaste 0,4 de 1,5 (27 %)')).toBeInTheDocument();
    expect(screen.getByText('Respuesta modelo')).toBeInTheDocument();
    expect(localStorage.getItem('qv-quiz-drafts:practica-biocel/desarrollo')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Repetir solo las malas' }));
    expect(await screen.findByText('Vale 1,5 puntos')).toBeInTheDocument();
    expect(screen.getByLabelText('Pregunta actual')).toHaveTextContent('1 / 1');
  });

  it('what was written and marked comes back on opening the test again, from this browser only', async () => {
    const user = userEvent.setup();
    const quiz = localQuizRepository(null);
    open(quiz);
    await chooseEssays(user);
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await user.type(await screen.findByRole('textbox', { name: 'Tu respuesta' }), 'Mi idea');
    await user.click(screen.getByRole('button', { name: 'Ver pauta' }));
    await user.click(switchOf(/^2\./));
    const saved = await quiz.load('practica-biocel');
    expect(JSON.stringify(saved)).not.toContain('Mi idea');
    cleanup();

    open(quiz);
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('textbox', { name: 'Tu respuesta' })).toHaveValue('Mi idea');
    expect(screen.getByText('Respuesta modelo').parentElement).not.toHaveFocus();
    expect(switchOf(/^2\./)).toBeChecked();
    expect(screen.getByText('Marcaste 0,3 de 1,5 puntos')).toBeInTheDocument();
  });

  it('«Ver pauta» takes the focus to the model answer, and coming back to a rubric shown before does not', async () => {
    const user = userEvent.setup();
    open();
    await chooseEssays(user);
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await user.click(await screen.findByRole('button', { name: 'Ver pauta' }));
    const model = () => screen.getByText('Respuesta modelo').parentElement;
    expect(model()).toHaveFocus();
    await user.keyboard('1');
    expect(switchOf(/^1\./)).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Saltar' }));
    await screen.findByText('Vale 1 punto');
    await user.keyboard(' ');
    expect(model()).toHaveFocus();
    await user.keyboard('{Enter}{Enter}');
    await screen.findByText('Vale 1,5 puntos');
    expect(switchOf(/^1\./)).toBeChecked();
    expect(model()).not.toHaveFocus();
  });

  it('one essay worth a point: «de 1 punto» in its results', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('switch', { name: /Membranas/ }));
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await screen.findByText('Vale 1 punto');
    await user.keyboard(' 1{Enter}{Enter}');
    expect(
      await screen.findByText('En las de desarrollo sacaste 0,5 de 1 punto (buena desde el 60 %).'),
    ).toBeInTheDocument();
  });

  it('a round with time: the essay has no bar, the question with alternatives does', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: /Tiempo por pregunta/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: '60 segundos' }));
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await screen.findByText('Vale 1,5 puntos');
    expect(screen.queryByRole('progressbar')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver pauta' }));
    await user.click(screen.getByRole('button', { name: 'Listo' }));
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByRole('list', { name: 'Alternativas' });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});
