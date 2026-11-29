// Tests of a section's statistics as shown: the share with its minimums (only how many, «x de n», with the range),
// the questions not seen with their round, a week's bars and each round's origin.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { QuizStats as Stats } from '../../model/stats';
import { QuizStats } from '../QuizStats';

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
        'Se cuentan tus últimas 200 rondas. En las que más fallas se cuentan tus últimas 1.000 respuestas.',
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
});
