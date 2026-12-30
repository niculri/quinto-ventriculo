// The shared toasts draw exactly the markup the pages drew by hand, and the one with an action does it or closes.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ACTION_TOAST_MS, ActionToast, LiveToast, StatusToast } from '../Toast';

const html = (node: ReactNode) => render(<>{node}</>).container.innerHTML;

describe('toasts', () => {
  it('the live region, empty and with a message, high and low', () => {
    expect(html(<LiveToast message={null} />)).toMatchInlineSnapshot(
      `"<div aria-live="polite" class="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4"></div>"`,
    );
    expect(html(<LiveToast message="Hecho" />)).toMatchInlineSnapshot(
      `"<div aria-live="polite" class="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4"><p class="rounded-lg bg-ink px-4 py-2 text-sm text-bg shadow-soft">Hecho</p></div>"`,
    );
    expect(html(<LiveToast message="Hecho" low />)).toMatchInlineSnapshot(
      `"<div aria-live="polite" class="pointer-events-none fixed inset-x-0 bottom-8 z-40 flex justify-center px-4"><p class="rounded-lg bg-ink px-4 py-2 text-sm text-bg shadow-soft">Hecho</p></div>"`,
    );
    expect(html(<LiveToast message="Hecho" corner />)).toContain('right-3');
    expect(html(<LiveToast message="Hecho" corner />)).toContain('Hecho');
  });
  it('the status', () => {
    expect(
      html(<StatusToast>Gracias: tu reporte le llegó al autor.</StatusToast>),
    ).toMatchInlineSnapshot(
      `"<div role="status" class="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><p class="rounded-lg bg-ink px-4 py-2 text-sm text-bg shadow-soft">Gracias: tu reporte le llegó al autor.</p></div>"`,
    );
  });

  it('with an action: it does it, or closes with its ✕', async () => {
    const onAction = vi.fn();
    const onClose = vi.fn();
    render(
      <ActionToast action="Deshacer" onAction={onAction} closeLabel="Cerrar" onClose={onClose}>
        Se activó algo
      </ActionToast>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Se activó algo');
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('with an action: it closes by itself, waits under the pointer or the focus, and a failure stays', () => {
    vi.useFakeTimers();
    try {
      const onClose = vi.fn();
      const toast = (text: string, stays = false) => (
        <ActionToast
          action="Deshacer"
          onAction={vi.fn()}
          closeLabel="Cerrar"
          onClose={onClose}
          stays={stays}
        >
          {text}
        </ActionToast>
      );
      const { rerender } = render(toast('Uno'));
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS - 1);
      });
      rerender(toast('Dos'));
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS - 1);
      });
      expect(onClose).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(onClose).toHaveBeenCalledOnce();

      const bubble = screen.getByText('Dos').parentElement!;
      fireEvent.pointerEnter(bubble);
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS * 2);
      });
      expect(onClose).toHaveBeenCalledOnce();
      fireEvent.pointerLeave(bubble);
      fireEvent.focus(screen.getByRole('button', { name: 'Deshacer' }));
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS * 2);
      });
      expect(onClose).toHaveBeenCalledOnce();
      fireEvent.blur(screen.getByRole('button', { name: 'Deshacer' }));
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS);
      });
      expect(onClose).toHaveBeenCalledTimes(2);

      rerender(toast('Falló', true));
      act(() => {
        vi.advanceTimersByTime(ACTION_TOAST_MS * 3);
      });
      expect(onClose).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
