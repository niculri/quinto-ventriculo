// Tests the notice of a session that stopped: how many answers wait, and «Reintentar» only where it can help.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionStopped } from '../StudyNotices';

const saves = (notSaved: number) => ({
  subscribe: () => () => true,
  notSaved,
  retry: vi.fn(),
  discard: vi.fn(),
});

describe('a session that stopped', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says how many answers were not saved and «Reintentar» tries them again', () => {
    const queue = saves(3);
    render(<SessionStopped failure={{ kind: 'notSaved' }} saves={queue} />);
    expect(
      screen.getByText('Quedaron 3 respuestas sin guardar: si vuelves a cargar, se pierden.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(queue.retry).toHaveBeenCalledOnce();
  });

  it('an undo refused by an older database: no count to give and only «Volver a cargar»', () => {
    render(<SessionStopped failure={{ kind: 'changedElsewhere' }} saves={saves(0)} />);
    expect(screen.queryByText(/sin guardar/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Volver a cargar' })).toBeInTheDocument();
  });

  it('«Volver a cargar» gives up what was held before the page goes, so the browser does not ask again', () => {
    const order: string[] = [];
    vi.stubGlobal('location', { href: window.location.href, reload: () => order.push('reload') });
    const queue = { ...saves(2), discard: () => order.push('discard') };
    render(<SessionStopped failure={{ kind: 'notSaved' }} saves={queue} />);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a cargar' }));
    expect(order).toEqual(['discard', 'reload']);
  });
});
