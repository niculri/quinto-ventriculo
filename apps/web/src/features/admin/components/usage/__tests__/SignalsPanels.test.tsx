// Tests SignalsPanels: empty states and populated clicks, funnels and friction lists.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SignalsPanels } from '../SignalsPanels';

describe('SignalsPanels', () => {
  it('shows empty notices when no signals exist', () => {
    render(<SignalsPanels signals={undefined} />);
    expect(screen.getByText('Todavía no hay clics registrados.')).toBeInTheDocument();
    expect(screen.getByText('Todavía no hay recorridos registrados.')).toBeInTheDocument();
    expect(screen.getByText('Sin puntos de fricción registrados.')).toBeInTheDocument();
  });

  it('renders clicks, funnel conversion shares and friction items', () => {
    render(
      <SignalsPanels
        signals={{
          clicks: [{ action: 'study.fullscreen', count: 14 }],
          funnels: [
            { step: 'study.open', count: 20 },
            { step: 'study.answer', count: 15 },
            { step: 'study.done', count: 10 },
          ],
          friction: [{ issue: 'empty_search', page: '/search', count: 7 }],
        }}
      />,
    );
    expect(screen.getByText('Pantalla completa (Anki)')).toBeInTheDocument();
    expect(screen.getByText('Anki · Primera respuesta')).toBeInTheDocument();
    expect(screen.getByText(/75\s*% del inicio/)).toBeInTheDocument();
    expect(screen.getByText('Búsqueda sin resultados')).toBeInTheDocument();
    expect(screen.getByText('/search')).toBeInTheDocument();
  });
});
