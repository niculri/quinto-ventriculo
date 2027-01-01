// Tests for AssessmentCorrections: hidden when empty, collapsible list with dates and news link when present.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Announcement } from '@qv/schema';
import { AssessmentCorrections } from '../AssessmentCorrections';

const CORRECTION: Announcement = {
  id: 1,
  kind: 'update',
  title: 'Corrección en nervio frénico',
  body: 'Se corrigió el origen radicular en la tarjeta T-AN-12.',
  items: [{ courseId: 'anatomia-2', assessmentId: 'anatomia-2/certamen-1' }],
  publishedAt: '2026-12-20T15:00:00.000Z',
};

describe('AssessmentCorrections', () => {
  it('renders nothing when there are no corrections', () => {
    const { container } = render(
      <MemoryRouter>
        <AssessmentCorrections corrections={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders a collapsible list of published corrections and a link to news', () => {
    render(
      <MemoryRouter>
        <AssessmentCorrections corrections={[CORRECTION]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('1 corrección publicada')).toBeInTheDocument();
    expect(screen.getByText('Corrección en nervio frénico')).toBeInTheDocument();
    expect(
      screen.getByText('Se corrigió el origen radicular en la tarjeta T-AN-12.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver todas las novedades' })).toHaveAttribute(
      'href',
      '/news',
    );
  });
});
