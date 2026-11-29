// Tests the explanations of an answered question: each alternative's, the key idea and what was corrected in it.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '@qv/schema';
import { Explanation } from '../Explanation';

const QUESTION: QuizQuestion = {
  id: 'p-1',
  kind: 'choice',
  prompt: '¿Cuál de las dos?',
  options: ['La primera', 'La segunda'],
  correct: 1,
  optionExplanations: ['<b>Falsa.</b> No es esa.', '<b>Verdadera.</b> Es esa.'],
  explanation: 'La idea inventada.',
  figures: [],
  figureBeside: false,
  fixedOrder: false,
};

describe('the explanations of a question', () => {
  it('what was corrected goes under the key idea, with its title', () => {
    const { container } = render(
      <Explanation
        question={{ ...QUESTION, change: 'Se corrigió la <b>clave</b>.' }}
        order={[0, 1]}
        chosen={0}
      />,
    );
    const titles = [...container.querySelectorAll('.rl')].map((x) => x.textContent);
    expect(titles).toEqual([
      'Por qué cada alternativa',
      'Idea clave',
      'Qué se cambió en esta pregunta',
    ]);
    expect(screen.getByText('clave').tagName).toBe('B');
  });

  it('without a change, there is no box for it', () => {
    render(<Explanation question={QUESTION} order={[0, 1]} chosen={1} />);
    expect(screen.queryByText('Qué se cambió en esta pregunta')).toBeNull();
  });
});
