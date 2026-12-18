// Tests the summary of «Uso»: each figure today, in 7 and in 30 days, the opens only when they are counted, and the line
// that says how they were counted.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FEW } from '@qv/schema';
import type { UsageOpens } from '@qv/schema';
import { emptyReport } from '../../../../../test/fixtures/usageReport';
import { UsageSummary } from '../UsageSummary';

const cells = (name: RegExp) =>
  within(screen.getByRole('row', { name }))
    .getAllByRole('cell')
    .map((c) => c.textContent);

const OPENS: UsageOpens = {
  totals: {
    today: { notes: 1, decks: 2, quizzes: FEW, searches: 4 },
    last7: { notes: 10, decks: 20, quizzes: 30, searches: 40 },
    last30: { notes: 100, decks: 200, quizzes: 300, searches: 1000 },
  },
  days: [],
  top: [],
  searches: [],
};

describe('UsageSummary', () => {
  it('the figures of each period; students «menos de 5» and the rest a dash when they are not exact', () => {
    const base = emptyReport();
    render(
      <UsageSummary
        report={{
          ...base,
          totals: {
            ...base.totals,
            today: { ...base.totals.today, activeStudents: FEW, ankiAnswers: FEW },
            last30: { ...base.totals.last30, activeStudents: 2500 },
          },
        }}
      />,
    );
    expect(cells(/Alumnos activos/)).toEqual(['menos de 5', '0', '2.500']);
    expect(cells(/Respuestas de Anki/)).toEqual(['—', '0', '0']);
  });

  it('the opens when they are counted, and the line with when they were counted', () => {
    render(<UsageSummary report={emptyReport({ opens: OPENS, opensStatus: 'ok' })} />);
    expect(cells(/Apuntes abiertos/)).toEqual(['1', '10', '100']);
    expect(cells(/Búsquedas/)).toEqual(['4', '40', '1.000']);
    expect(cells(/Tests abiertos/)).toEqual(['—', '30', '300']);
    expect(screen.getByRole('status')).toHaveTextContent(/^Al .+\.$/);
  });

  it('opens that are not configured show dashes and say so', () => {
    render(<UsageSummary report={emptyReport({ opensStatus: 'not_configured' })} />);
    expect(cells(/Apuntes abiertos/)).toEqual(['—', '—', '—']);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Las aperturas y las búsquedas no están configuradas en este sitio.',
    );
  });

  it('opens that could not be read say so', () => {
    render(<UsageSummary report={emptyReport({ opensStatus: 'unavailable' })} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'No se pudieron leer las aperturas y las búsquedas. Intenta de nuevo en un rato.',
    );
  });
});
