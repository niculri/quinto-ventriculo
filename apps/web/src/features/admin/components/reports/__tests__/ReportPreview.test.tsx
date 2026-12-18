// Tests what a report opens over the reports page: a card as in Anki, a test's question with its answer, and which
// reports can be opened at all.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithServices } from '../../../../../test/cardsUiRender';
import { QUIZ } from '../../../../../test/fixtures/quiz';
import type { ReportGroup } from '../../../../reports/api/repository';
import { canPreview, PreviewButton, ReportPreview } from '../ReportPreview';

const group = (over: Partial<ReportGroup>): ReportGroup => ({
  kind: 'card',
  targetId: 'guid:0',
  code: 'T-PR-01-001',
  version: 1,
  title: null,
  path: null,
  reporters: 1,
  firstAt: '2026-11-08T12:00:00.000Z',
  lastAt: '2026-11-08T12:00:00.000Z',
  resolution: null,
  reports: [],
  ...over,
});

const report = (location: Record<string, string>) => ({
  id: 'r',
  category: 'fact' as const,
  comment: 'c',
  location,
  version: null,
  createdAt: '2026-11-08T12:00:00.000Z',
  reporter: null,
});

const question = (location: Record<string, string>, over: Partial<ReportGroup> = {}) =>
  group({
    kind: 'quiz_question',
    targetId: `${QUIZ.id}/D-p01-03`,
    reports: [report(location)],
    ...over,
  });

describe('canPreview', () => {
  it('a card opens as in Anki', () => {
    expect(canPreview(group({}))).toBe(true);
  });

  it('a question opens when its report says the section; an article does not', () => {
    expect(canPreview(question({ sectionId: 'pautas' }))).toBe(true);
    expect(canPreview(question({}))).toBe(false);
    expect(canPreview(question({ sectionId: 'pautas' }, { reports: [] }))).toBe(false);
    expect(canPreview(question({ sectionId: 'pautas' }, { targetId: 'sin-pregunta' }))).toBe(false);
    expect(canPreview(group({ kind: 'note', targetId: 'AP-1' }))).toBe(false);
  });
});

describe('PreviewButton', () => {
  it('asks to open what the report is about', async () => {
    const onClick = vi.fn();
    renderWithServices(<PreviewButton onClick={onClick} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ver' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('ReportPreview', () => {
  it('a card is shown by its code and place, from the deck its report says', async () => {
    const onClose = vi.fn();
    renderWithServices(
      <ReportPreview
        group={group({
          targetId: 'cloze-1:0',
          title: 'La columna tiene […] vértebras […]',
          reports: [report({ deckId: '20' })],
        })}
        onClose={onClose}
      />,
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/1 de 1/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('a card whose report does not say the deck still opens', async () => {
    renderWithServices(
      <ReportPreview group={group({ targetId: 'cloze-1:0' })} onClose={vi.fn()} />,
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('a question shows its alternatives and answer under the title of the report', async () => {
    renderWithServices(
      <ReportPreview
        group={question({ sectionId: 'pautas' }, { title: 'Un gel de RT-PCR' })}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Un gel de RT-PCR' })).toBeInTheDocument();
    expect(await screen.findByText('¿Qué muestra el gel?')).toBeInTheDocument();
    expect(screen.getByText('Splicing alternativo')).toBeInTheDocument();
  });

  it('a question without a title is called «Pregunta reportada», and closing it asks to close', async () => {
    const onClose = vi.fn();
    renderWithServices(
      <ReportPreview group={question({ sectionId: 'pautas' })} onClose={onClose} />,
    );
    expect(await screen.findByRole('heading', { name: 'Pregunta reportada' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('what has no preview shows nothing', () => {
    const { container } = renderWithServices(
      <ReportPreview group={group({ kind: 'note', targetId: 'AP-1' })} onClose={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
