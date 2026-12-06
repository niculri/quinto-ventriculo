// Tests of a section's statistics as shown: the share with its minimums (only how many, «x de n», with the range),
// the questions not seen with their round, a week's bars, each round's origin and the page without rounds.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WEEKS_DETAIL } from '../../../../test/fixtures/quizWeeks';
import { questionIndex } from '../../model/entries';
import type { QuizStats as Stats } from '../../model/stats';
import { NoRounds, QuizStats } from '../QuizStats';

const STATS: Stats = {
  finished: 4,
  first: { answered: 20, right: 14 },
  total: 22,
  unseen: ['x', 'y'],
  byGroup: [
    { id: 'g1', name: 'Certamen <b>2025</b>', tally: { answered: 12, right: 7 } },
    { id: 'g2', name: 'Certamen 2024', tally: { answered: 8, right: 7 } },
  ],
  byUnit: [
    { id: 's09', name: 'S9 · Cuello', tally: { answered: 20, right: 14 } },
    { id: 's10', name: 'S10 · Hombro', tally: { answered: 0, right: 0 } },
  ],
  hardest: [],
  essays: null,
  rounds: [
    {
      id: 'r1',
      origin: 'repeat_wrong',
      questionCount: 5,
      answered: 5,
      correct: 4,
      status: 'finished',
      startedAt: '2026-11-29T15:40:00.000Z',
      finishedAt: '2026-11-29T15:45:00.000Z',
    },
  ],
  partial: { rounds: 200, answers: 1000 },
};

const rowsOf = (title: string) =>
  [...screen.getByRole('heading', { name: title }).parentElement!.querySelectorAll('li')].map(
    (li) => [li.textContent, li.querySelector<HTMLElement>('[style]')!.style.width],
  );

describe('QuizStats', () => {
  it('from 20 first attempts, the share with its range; from 10, «x de n»; under 10, only how many', () => {
    render(<QuizStats stats={STATS} replacing={false} onPractice={() => undefined} />);
    expect(screen.getByRole('region', { name: 'Tus resultados' })).toHaveTextContent(
      'Rondas terminadas4Preguntas respondidas20Buenas14 de 20entre 48 y 85 %' +
        'En las rondas terminadas y en «Tus rondas» se cuentan tus últimas 200 rondas. ' +
        'En las que más fallas se cuentan tus últimas 1.000 respuestas.',
    );
    expect(rowsOf('Por grupo')).toEqual([
      ['Certamen 20257 de 12', '58%'],
      ['Certamen 20248 respondidas', '0%'],
    ]);
    expect(rowsOf('Por semana')).toEqual([
      ['S9 · Cuello14 de 20 · entre 48 y 85 %', '70%'],
      ['S10 · HombroSin respuestas', '0%'],
    ]);
    expect(screen.getByText('Repetir las malas · 5 preguntas')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Las que más fallas' })).toBeNull();
  });

  it('the ones not seen: how many are left, and a round of them', async () => {
    const onPractice = vi.fn();
    render(<QuizStats stats={STATS} replacing={false} onPractice={onPractice} />);
    expect(screen.getByText('Preguntas vistas: 20 de 22').parentElement).toHaveTextContent(
      'Preguntas vistas: 20 de 22 · te faltan 2',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Practicar las 2 que no has visto' }));
    expect(onPractice).toHaveBeenCalledWith(['x', 'y']);
    expect(screen.queryByText('La ronda a medias se descarta.')).toBeNull();
  });

  it('over a round halfway, the round of the ones not seen says it is discarded', () => {
    render(<QuizStats stats={STATS} replacing onPractice={() => undefined} />);
    expect(
      screen.getByRole('button', { name: 'Practicar las 2 que no has visto' }).parentElement,
    ).toHaveTextContent('La ronda a medias se descarta.');
  });

  it('from 10 first attempts and under 20, «x de n» without the range; one not seen, one missed most, no rounds', async () => {
    const a1 = questionIndex(WEEKS_DETAIL).get('a1')!;
    const onPractice = vi.fn();
    render(
      <QuizStats
        stats={{
          ...STATS,
          first: { answered: 12, right: 9 },
          unseen: ['x'],
          hardest: [
            {
              entry: { ...a1, question: { ...a1.question, origin: 'Certamen 2021' } },
              answered: 2,
              wrong: 2,
            },
          ],
          rounds: [],
          partial: { rounds: 200, answers: null },
        }}
        replacing={false}
        onPractice={onPractice}
      />,
    );
    expect(screen.getByRole('region', { name: 'Tus resultados' })).toHaveTextContent(
      // Without a range its line stays, blank, so nothing moves when it comes.
      'Rondas terminadas4Preguntas respondidas12Buenas9 de 12 ' +
        'En las rondas terminadas y en «Tus rondas» se cuentan tus últimas 200 rondas.',
    );
    expect(screen.getByText('Preguntas vistas: 21 de 22').parentElement).toHaveTextContent(
      'Preguntas vistas: 21 de 22 · te falta 1',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Practicar la que no has visto' }));
    expect(onPractice).toHaveBeenLastCalledWith(['x']);
    const hardest = screen.getByRole('heading', { name: 'Las que más fallas' }).parentElement!;
    expect(hardest.querySelector('li')).toHaveTextContent('¿Pregunta a1?Certamen 2021');
    await userEvent.click(screen.getByRole('button', { name: 'Practicar esta' }));
    expect(onPractice).toHaveBeenLastCalledWith(['a1']);
    expect(screen.queryByRole('heading', { name: 'Tus rondas' })).toBeNull();
  });

  it('only the answers cut: the note says only that', () => {
    render(
      <QuizStats
        stats={{ ...STATS, partial: { rounds: null, answers: 1000 } }}
        replacing={false}
        onPractice={() => undefined}
      />,
    );
    expect(screen.getByRole('region', { name: 'Tus resultados' })).toHaveTextContent(
      /entre 48 y 85 %En las que más fallas se cuentan tus últimas 1\.000 respuestas\.$/,
    );
  });

  it('with one group and one week, neither list', () => {
    render(
      <QuizStats
        stats={{ ...STATS, byGroup: STATS.byGroup.slice(0, 1), byUnit: STATS.byUnit.slice(0, 1) }}
        replacing={false}
        onPractice={() => undefined}
      />,
    );
    expect(screen.queryByRole('heading', { name: 'Por grupo' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Por semana' })).toBeNull();
  });

  it('without rounds: «esta pestaña» only with tabs, and the weeks only when there are', () => {
    render(
      <MemoryRouter>
        <NoRounds test="/tests/x" tabs={false} weeks={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Todavía no haces rondas de este test');
    expect(screen.getByText(/cómo te va por grupo, las que más fallas/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al test' })).toHaveAttribute('href', '/tests/x');
    document.body.innerHTML = '';
    render(
      <MemoryRouter>
        <NoRounds test="/tests/x" tabs weeks />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent(
      'Todavía no haces rondas en esta pestaña',
    );
    expect(screen.getByText(/por grupo y por semana/)).toBeInTheDocument();
  });

  it('with essays answered, their mean score', () => {
    render(
      <QuizStats
        stats={{ ...STATS, essays: { answers: 3, percent: 68 } }}
        replacing={false}
        onPractice={() => undefined}
      />,
    );
    const essays = screen.getByRole('region', { name: 'Preguntas de desarrollo' });
    expect(essays).toHaveTextContent(
      'Desarrollo: en promedio sacas el 68 % del puntaje · en 3 respuestas, buena desde el 60 %',
    );
  });
});
