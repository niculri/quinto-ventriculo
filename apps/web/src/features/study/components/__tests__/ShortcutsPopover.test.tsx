// Tests ShortcutsPopover: toggle by click and «?», close by Escape and outside click, and mode-specific lists.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ShortcutsPopover } from '../ShortcutsPopover';

describe('ShortcutsPopover', () => {
  it('opens and closes via button, ?, Escape and outside click, adapting to simple vs full mode', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ShortcutsPopover mode="study" full={false} fourButtons={false} />);

    const btn = screen.getByRole('button', { name: 'Atajos de teclado' });
    expect(btn).toHaveAttribute('title', 'Atajos de teclado (?)');
    expect(btn).toHaveAttribute('aria-expanded', 'false');

    await user.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Atajos de teclado' })).toBeInTheDocument();
    expect(screen.getByText('Saltar por hoy')).toBeInTheDocument();
    expect(screen.queryByText('Difícil')).toBeNull();

    // Pressing Escape closes it; pressing Escape when already closed does nothing.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Atajos de teclado' })).toBeNull();
    await user.keyboard('{Escape}');

    // Typing ? inside an input or with Ctrl is ignored; plain ? opens it.
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
    expect(screen.queryByRole('region', { name: 'Atajos de teclado' })).toBeNull();
    input.remove();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', ctrlKey: true }));
    expect(screen.queryByRole('region', { name: 'Atajos de teclado' })).toBeNull();

    await user.keyboard('?');
    expect(screen.getByRole('region', { name: 'Atajos de teclado' })).toBeInTheDocument();

    // Clicking inside keeps it open; clicking outside closes it.
    fireEvent.pointerDown(screen.getByText('Atajos de teclado'));
    expect(screen.getByRole('region', { name: 'Atajos de teclado' })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('region', { name: 'Atajos de teclado' })).toBeNull();

    // Full mode with 4 buttons shows advanced shortcuts.
    rerender(<ShortcutsPopover mode="study" full fourButtons />);
    await user.click(btn);
    expect(screen.getByText('Difícil')).toBeInTheDocument();
    expect(screen.getByText('Enterrar nota')).toBeInTheDocument();
    expect(screen.getByText('Bandera de color')).toBeInTheDocument();
  });

  it('shows the review-mode shortcut list', async () => {
    const user = userEvent.setup();
    render(<ShortcutsPopover mode="review" />);
    await user.click(screen.getByRole('button', { name: 'Atajos de teclado' }));
    expect(screen.getByText('Mostrar respuesta')).toBeInTheDocument();
    expect(screen.queryByText('Deshacer')).toBeNull();
  });
});
