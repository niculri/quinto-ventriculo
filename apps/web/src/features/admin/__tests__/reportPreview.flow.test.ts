// Tests «Ver» in «Reportes»: the reported card or test question opens over the same page, without leaving it.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { QUIZ } from '../../../test/fixtures/quiz';
import { renderApp } from '../../../test/render';
import { localReportsRepository } from '../../reports/api/repository';
import type { ReportGroup } from '../../reports/api/repository';
import { localAdminRepository } from '../api/repository';

const AT = '2026-11-08T12:00:00.000Z';

const group = (over: Partial<ReportGroup>): ReportGroup => ({
  kind: 'card',
  targetId: 's@/AqX%n?#/0',
  code: 'T-PR-01-001',
  version: 2,
  title: null,
  path: null,
  reporters: 1,
  firstAt: AT,
  lastAt: AT,
  resolution: null,
  reports: [
    {
      id: 'r1',
      category: 'fact',
      comment: 'Comentario',
      location: { deckId: '20' },
      version: 2,
      createdAt: AT,
      reporter: null,
    },
  ],
  ...over,
});

const show = (open: ReportGroup[]) =>
  renderApp('/admin/reports', {
    admin: localAdminRepository({ admin: true }),
    reports: {
      ...localReportsRepository({ admin: true }),
      queue: async () => ({ open, resolved: [], blocked: [] }),
    },
    api: fakeApi({ catalog: async () => CATALOG }),
  });

describe('«Ver» in a report', () => {
  it('a card opens in a dialog over the reports, which stay where they were', async () => {
    const { router } = show([group({})]);
    const list = await screen.findByRole('region', { name: 'Errores reportados' });
    await userEvent.click(await within(list).findByRole('button', { name: 'Ver' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/T-PR-01-001/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/reports');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Errores reportados' })).toBeInTheDocument();
  });

  it('a test question opens with its alternatives, the right one marked, and its explanation', async () => {
    const question = group({
      kind: 'quiz_question',
      targetId: `${QUIZ.id}/D-p01-03`,
      code: null,
      version: null,
      title: 'Preguntas de práctica · Pregunta 1',
      reports: [{ ...group({}).reports[0]!, location: { sectionId: 'pautas' } }],
    });
    const { router } = show([question]);
    const list = await screen.findByRole('region', { name: 'Errores reportados' });
    await userEvent.click(await within(list).findByRole('button', { name: 'Ver' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Preguntas de práctica · Pregunta 1',
    });
    expect(await within(dialog).findByText('¿Qué muestra el gel?')).toBeInTheDocument();
    expect(within(dialog).getByText('Splicing alternativo').closest('li')).toHaveTextContent(
      'la correcta',
    );
    expect(within(dialog).getByText('La idea clave.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/reports');
  });

  it('a question whose report does not say its section has no «Ver»', async () => {
    show([group({ kind: 'quiz_question', targetId: `${QUIZ.id}/D-p01-03`, code: null })]);
    const list = await screen.findByRole('region', { name: 'Errores reportados' });
    await within(list).findByText(/D-p01-03/);
    expect(within(list).queryByRole('button', { name: 'Ver' })).not.toBeInTheDocument();
  });
});
