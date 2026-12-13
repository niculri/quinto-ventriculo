// What the verdict says: right, right with a typo, wrong (and when only for not saying what it is), out of time, and
// turned around by the student.
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CaResult } from '@qv/gymkana';
import { CaVerdict } from '../CaVerdict';

const result = (over: Partial<CaResult>): CaResult => ({
  text: 'recto lateal',
  score: 0.95,
  correct: true,
  timedOut: false,
  manual: false,
  at: '2026-11-24T12:00:00.000Z',
  ...over,
});

describe('CaVerdict', () => {
  it.each([
    [{}, 'lucide-check', 'Buena, revisa la ortografía'],
    [{ score: 1 }, 'lucide-check', 'Buena'],
    [{ correct: false, score: 0 }, 'lucide-x', 'Mala'],
    [{ correct: false, score: 0, timedOut: true }, 'lucide-x', 'Se acabó el tiempo'],
    [{ correct: false, timedOut: true, manual: true }, 'lucide-x', 'Mala (la corregiste tú)'],
    [{ manual: true }, 'lucide-check', 'Buena (la corregiste tú)'],
  ] as const)('%o says, with %s, «%s»', (over, icon, title) => {
    render(<CaVerdict result={result(over)} name="Músculo recto lateral" onToggle={vi.fn()} />);
    const line = screen.getByRole('status').firstElementChild!;
    expect(line.textContent).toBe(title);
    expect(line.querySelector('svg')).toHaveClass(icon);
  });

  it('says what the answer did not say it is, while it counts as wrong', () => {
    const wrong = result({
      text: 'axilar',
      correct: false,
      score: 0,
      kinds: ['arteria', 'vena', 'nervio'],
    });
    const { rerender } = render(
      <CaVerdict result={wrong} name="Arteria axilar" onToggle={vi.fn()} />,
    );
    const notice = screen.getByText('Faltó decir qué es: arteria, vena o nervio.');
    // In one line, like the others, so that the box under the card keeps its height.
    expect(notice).toHaveClass('truncate');
    expect(notice).toHaveAttribute('title', 'Faltó decir qué es: arteria, vena o nervio.');
    rerender(
      <CaVerdict result={{ ...wrong, kinds: ['tendón'] }} name="Tendón" onToggle={vi.fn()} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Faltó decir qué es: tendón.');
    rerender(
      <CaVerdict
        result={{ ...wrong, correct: true, manual: true }}
        name="Arteria axilar"
        onToggle={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('Faltó decir');
    rerender(<CaVerdict result={result({ correct: false })} name="Músculo" onToggle={vi.fn()} />);
    expect(screen.getByRole('status')).not.toHaveTextContent('Faltó decir');
  });

  it('crosses out a wrong answer', () => {
    render(
      <CaVerdict
        result={result({ correct: false })}
        name="Músculo recto lateral"
        onToggle={vi.fn()}
      />,
    );
    expect(screen.getByText('recto lateal').tagName).toBe('DEL');
  });
});
