// Tests the answers' row: no button looks hovered until the pointer moves over the row.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AnswerRow } from '../AnswerRow';
import { ANSWER_BUTTON } from '../ratings';

describe('the answers’ row', () => {
  it('lights a button under the pointer only once the pointer has moved', () => {
    render(
      <AnswerRow columns="grid-cols-2">
        <button type="button" className={ANSWER_BUTTON}>
          Otra vez
        </button>
        <button type="button" className={ANSWER_BUTTON}>
          Bien
        </button>
      </AnswerRow>,
    );
    const row = screen.getByRole('button', { name: 'Bien' }).parentElement!;
    expect(ANSWER_BUTTON).toMatch(/\bin-data-moved:hover:bg-surface-2\b/);
    expect(ANSWER_BUTTON).not.toMatch(/(^|\s)hover:bg-surface-2\b/);
    expect(row).not.toHaveAttribute('data-moved');
    fireEvent.pointerMove(row);
    expect(row).toHaveAttribute('data-moved');
  });
});
