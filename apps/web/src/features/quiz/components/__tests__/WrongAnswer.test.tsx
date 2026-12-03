// Tests a wrong answer in the results: the one chosen, or that the time ran out, beside the right one.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ESSAY_DETAIL } from '../../../../test/fixtures/quiz';
import { WEEKS_DETAIL } from '../../../../test/fixtures/quizWeeks';
import { questionIndex } from '../../model/entries';
import { WrongAnswer } from '../WrongAnswer';

const entry = questionIndex(WEEKS_DETAIL).get('a1')!;

describe('WrongAnswer', () => {
  it('says the time ran out when nothing was chosen', () => {
    render(<WrongAnswer entry={entry} chosen={null} onReport={() => undefined} />);
    expect(screen.getByText('Sin responder: se acabó el tiempo')).toBeInTheDocument();
    expect(screen.getByText('Sí')).toBeInTheDocument();
  });

  it('shows the alternative chosen', () => {
    render(<WrongAnswer entry={entry} chosen={1} onReport={() => undefined} />);
    expect(screen.getByText('No')).toBeInTheDocument();
  });

  it('an essay: its points and its model answer; none saved reads as 0', () => {
    const essay = questionIndex(ESSAY_DETAIL).get('E-02')!;
    const { unmount } = render(
      <WrongAnswer entry={essay} chosen={null} score={0.5} onReport={() => undefined} />,
    );
    expect(screen.getByText('Sacaste 0,5 de 1 (50 %)')).toBeInTheDocument();
    expect(screen.getByText('Guarda energía en sus enlaces…')).toBeInTheDocument();
    unmount();
    render(<WrongAnswer entry={essay} chosen={null} onReport={() => undefined} />);
    expect(screen.getByText('Sacaste 0 de 1 (0 %)')).toBeInTheDocument();
  });
});
