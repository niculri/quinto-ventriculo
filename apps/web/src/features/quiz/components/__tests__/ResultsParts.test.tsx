// Tests of the parts of a results page: the figures, the bars, the ones missed with their round and the rounds of ten
// in ten.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PastRound } from '@qv/schema/user';
import { Hardest, ResultsFigures, RoundList, TallyList } from '../ResultsParts';

const round = (i: number): PastRound => ({
  id: `r${i}`,
  origin: 'cover',
  questionCount: 5,
  answered: i % 2 ? 5 : 2,
  correct: 1,
  status: i % 2 ? 'finished' : 'active',
  startedAt: `2026-11-${String(10 + i).padStart(2, '0')}T15:00:00.000Z`,
  finishedAt: null,
});

describe('ResultsParts', () => {
  it('the figures under their labels, with their note', () => {
    render(
      <ResultsFigures
        label="Cifras"
        items={[
          ['Uno', '1'],
          ['Dos', <b key="b">2</b>],
        ]}
        note="Solo una parte."
      />,
    );
    expect(screen.getByRole('region', { name: 'Cifras' })).toHaveTextContent(
      'Uno1Dos2Solo una parte.',
    );
  });

  it('a bar per row, empty without a share', () => {
    render(
      <TallyList
        title="Por grupo"
        rows={[
          { key: 'a', label: 'A', share: 40, text: '2 de 5' },
          { key: 'b', label: 'B', share: null, text: '3 respondidas' },
        ]}
      />,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual(['A2 de 5', 'B3 respondidas']);
    const widths = rows.map((r) => r.querySelector<HTMLElement>('[style]')!.style.width);
    expect(widths).toEqual(['40%', '0%']);
  });

  it('the ones missed most, with a round of just them and what it replaces', async () => {
    const onPractice = vi.fn();
    render(
      <Hardest
        items={[
          { key: 'q1', label: 'Primera', hint: 'De un grupo', answered: 3, wrong: 3 },
          { key: 'q2', label: 'Segunda', answered: 2, wrong: 1 },
        ]}
        practice="Practicar estas 2"
        replacing
        onPractice={onPractice}
      />,
    );
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'PrimeraDe un grupo3 malas de 3',
      'Segunda1 mala de 2',
    ]);
    expect(screen.getByText('La ronda a medias se descarta.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Practicar estas 2' }));
    expect(onPractice).toHaveBeenCalledWith(['q1', 'q2']);
  });

  it('the rounds ten at a time, each with its line, score and state', async () => {
    render(
      <RoundList
        rounds={Array.from({ length: 12 }, (_, i) => round(i))}
        detail={(r) => `de ${r.id}`}
      />,
    );
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      /de r0.*1 de 2 buenas · A medias: 2 de 5$/,
    );
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('1 de 5 buenas · Terminada');
    await userEvent.click(screen.getByRole('button', { name: 'Ver más rondas' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.queryByRole('button', { name: 'Ver más rondas' })).toBeNull();
  });
});
