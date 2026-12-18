// Tests of one question as its author checks a report of it: its answer and rubric by kind, and what shows while it
// loads, when it cannot be read and when it is no longer in the test.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { QuizSectionDetail } from '@qv/schema';
import { ApiRequestError } from '../../../../shared/lib/api';
import { fakeApi } from '../../../../test/fakes/api';
import { renderWithServices } from '../../../../test/cardsUiRender';
import { ESSAY_DETAIL, QUIZ, QUIZ_SECTIONS } from '../../../../test/fixtures/quiz';
import { QuestionPreview } from '../QuestionPreview';

const SHORT_DETAIL: QuizSectionDetail = {
  quizId: QUIZ.id,
  sectionId: 'pautas',
  groups: [
    {
      id: '01',
      name: 'Transcripción',
      questions: [
        {
          id: 'S-01',
          kind: 'short',
          prompt: '¿Dónde se une la ARN polimerasa?',
          answer: 'Al promotor',
          figures: [],
          figureBeside: false,
        },
      ],
    },
  ],
};

const preview = (questionId: string, sectionId = 'pautas') => (
  <QuestionPreview quizId={QUIZ.id} sectionId={sectionId} questionId={questionId} />
);
const withSection = (detail: QuizSectionDetail) => fakeApi({ quizSection: async () => detail });

describe('QuestionPreview', () => {
  it('says it is loading until the test and its section arrive', async () => {
    renderWithServices(preview('D-p01-03'));
    expect(screen.getByText('Cargando la pregunta…')).toBeInTheDocument();
    expect(await screen.findByText('¿Qué muestra el gel?')).toBeInTheDocument();
  });

  it('a question with alternatives shows them with the right one marked, and nothing to answer', async () => {
    renderWithServices(preview('D-p01-03'));
    const right = await screen.findByText('Splicing alternativo');
    expect(right.closest('.opt')).toHaveClass('buena');
    expect(right.closest('.opt')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'La sabía' })).not.toBeInTheDocument();
  });

  it('a short question shows its answer, without asking whether it was known', async () => {
    renderWithServices(preview('S-01'), { api: withSection(SHORT_DETAIL) });
    expect(await screen.findByText('¿Dónde se une la ARN polimerasa?')).toBeInTheDocument();
    expect(screen.getByText('Respuesta')).toBeInTheDocument();
    expect(screen.getByText('Al promotor')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'La sabía' })).not.toBeInTheDocument();
  });

  it('a photo of the question is shown, and touching it does not open it bigger', async () => {
    const choice = QUIZ_SECTIONS.pautas!.groups[0]!.questions[0]!;
    const detail: QuizSectionDetail = {
      ...QUIZ_SECTIONS.pautas!,
      groups: [
        {
          ...QUIZ_SECTIONS.pautas!.groups[0]!,
          questions: [
            {
              ...choice,
              figures: [
                {
                  kind: 'image',
                  media: 'tests/aaaa.webp',
                  src: '/api/media/tests/aaaa.webp?e=4102444800&s=prueba',
                  alt: 'Un gel inventado',
                  width: 300,
                  height: 200,
                },
              ],
            },
          ],
        },
      ],
    };
    renderWithServices(preview('D-p01-03'), { api: withSection(detail) });
    await userEvent.click(await screen.findByRole('button', { name: /Un gel inventado/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('¿Qué muestra el gel?')).toBeInTheDocument();
  });

  it('an essay shows its answer and its rubric', async () => {
    renderWithServices(preview('E-01', 'desarrollo'), { api: withSection(ESSAY_DETAIL) });
    expect(await screen.findByText(/Explica qué hace una bomba de iones/)).toBeInTheDocument();
    expect(screen.getByText('Propone un control')).toBeInTheDocument();
  });

  it('a question that is no longer in the section says so', async () => {
    renderWithServices(preview('ya-no-esta'));
    expect(await screen.findByText(/Esta pregunta ya no está en el test/)).toBeInTheDocument();
  });

  it('what cannot be read says so and reads again on «Reintentar»', async () => {
    let tries = 0;
    const api = fakeApi({
      quizSection: async (id, section) => {
        if (tries++ === 0) throw new ApiRequestError(503, 'unavailable', 'Sin conexión.');
        const detail = id === QUIZ.id ? QUIZ_SECTIONS[section] : undefined;
        if (!detail) throw new ApiRequestError(404, 'not_found', 'No existe.');
        return detail;
      },
    });
    renderWithServices(preview('D-p01-03'), { api });
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('¿Qué muestra el gel?')).toBeInTheDocument();
  });
});
