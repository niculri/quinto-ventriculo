// Tests for StudyCardArea's «Corregida» badge: shown only when the card was corrected since last review.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Shown } from '@qv/study';
import { ApiClientContext } from '../../../../shared/hooks/useApi';
import { fakeApi } from '../../../../test/fakes/api';
import { CARDS } from '../../../../test/fixtures/cards';
import type { StudyActions } from '../../hooks/useStudySession';
import { StudyCardArea } from '../StudyCardArea';

const card = CARDS['s@/AqX%n?#/0']!;
const shown = {
  entry: { noteGuid: card.noteGuid, ord: card.ord, deckId: card.deckId, kind: 'review' },
  labels: ['10 min', '1 d', '4 d', '7 d'],
  shownAt: 1_000,
  capSecs: 60,
} as unknown as Shown;
const act: StudyActions = {
  open: vi.fn(),
  tick: vi.fn(),
  reveal: vi.fn(),
  answer: vi.fn(),
  hide: vi.fn(),
  flag: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  skipMissing: vi.fn(),
};

function mount(corrected: boolean) {
  const api = { ...fakeApi(), card: () => Promise.resolve(card) };
  return render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={new QueryClient()}>
        <StudyCardArea
          act={act}
          shown={shown}
          revealed={false}
          failed={false}
          night={false}
          fourButtons={true}
          timer={false}
          corrected={corrected}
          autoRevealSeconds={0}
          autoRevealPaused={false}
        />
      </QueryClientProvider>
    </ApiClientContext>,
  );
}

describe('StudyCardArea corrected badge', () => {
  it('shows «Corregida» when corrected is true and omits it when false', () => {
    const first = mount(true);
    expect(screen.getByTestId('card-corrected')).toHaveTextContent('Corregida');
    first.unmount();
    mount(false);
    expect(screen.queryByTestId('card-corrected')).toBeNull();
  });
});
