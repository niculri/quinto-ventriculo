// A semester's or a year's button: empty, filled up to how many courses are in its status, or solid when all are.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GroupButton } from '../GroupButton';

const button = (props: Partial<Parameters<typeof GroupButton>[0]> = {}) => {
  const onClick = vi.fn();
  render(
    <GroupButton tone="passed" state={null} label="Marcar todo" onClick={onClick} {...props}>
      ✓ Pasado
    </GroupButton>,
  );
  return { el: screen.getByRole('button', { name: 'Marcar todo' }), onClick };
};

describe('GroupButton', () => {
  it('without «Mi avance» or with none in its status it is empty and not pressed', () => {
    const { el, onClick } = button();
    expect(el).toHaveAttribute('aria-pressed', 'false');
    expect(el).toHaveClass('bg-surface');
    expect(el.getAttribute('style')).toBeNull();
    el.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('with some it is half pressed and filled from the left up to their part', () => {
    const { el } = button({ tone: 'studying', state: { done: 1, total: 4 } });
    expect(el).toHaveAttribute('aria-pressed', 'mixed');
    expect(el).toHaveClass('border-studying');
    expect(el.style.background).toContain('25%');
  });

  it('with all it is pressed and solid', async () => {
    const { el, onClick } = button({ state: { done: 3, total: 3 } });
    expect(el).toHaveAttribute('aria-pressed', 'true');
    expect(el).toHaveClass('bg-ok', 'text-bg');
    await userEvent.click(el);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
