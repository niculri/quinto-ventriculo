// The figures of the «Resultados» tab: each one under its label, and what they count when only part was read.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GymkanaResults } from '../../model/results';
import { ResultsFigures } from '../ResultsParts';

const RESULTS: GymkanaResults = {
  finished: 3,
  totals: { answered: 1234, right: 617 },
  byPriority: [],
  byRegion: [],
  hardest: [],
  rounds: [],
  partial: null,
};

const figures = (partial: GymkanaResults['partial']) => {
  const { unmount } = render(<ResultsFigures results={{ ...RESULTS, partial }} />);
  const text = screen.getByRole('region', { name: 'Tus resultados en el Modo CA' }).textContent;
  unmount();
  return text;
};

describe('ResultsFigures', () => {
  it('shows the rounds finished, the stations answered and the share right', () => {
    expect(figures(null)).toBe('Rondas terminadas3Estaciones respondidas1.234Buenas50 %');
  });

  it('says what it counts when it read only the last rounds, the last answers or both', () => {
    expect(figures({ rounds: 200, answers: null })).toContain('Se cuentan tus últimas 200 rondas.');
    expect(figures({ rounds: 200, answers: 1000 })).toContain(
      'Se cuentan tus últimas 200 rondas. Por prioridad, por región y en las que más fallas se cuentan tus últimas 1.000 respuestas.',
    );
  });
});
