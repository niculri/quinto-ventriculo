// Tests FullscreenButton: accessible labels, pressed state, toggle and blur on click.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FullscreenButton } from '../FullscreenButton';

describe('FullscreenButton', () => {
  it('shows enter/exit labels, toggles on click and blurs itself', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(<FullscreenButton fullscreen={false} onToggle={onToggle} />);

    const btn = screen.getByRole('button', { name: 'Pantalla completa' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(btn).toHaveAttribute('title', 'Pantalla completa (F)');

    await user.click(btn);
    expect(onToggle).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(btn);

    rerender(<FullscreenButton fullscreen onToggle={onToggle} className="extra" />);
    const exitBtn = screen.getByRole('button', { name: 'Salir de pantalla completa' });
    expect(exitBtn).toHaveAttribute('aria-pressed', 'true');
    expect(exitBtn).toHaveAttribute('title', 'Salir de pantalla completa (F)');
    expect(exitBtn.className).toContain('extra');
  });
});
