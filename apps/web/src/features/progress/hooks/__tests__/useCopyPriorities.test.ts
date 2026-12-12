// Tests that studying copies each card's priority in the content to the student's row, so the counts follow it.
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DECK_PATH } from '../../../../test/fixtures/deck';
import { renderApp } from '../../../../test/render';
import { localStudyRepository } from '../../api/repository';
import type { StudyRepository } from '../../api/repository';

async function answered(study: StudyRepository, noteGuid: string, ord: number, deckId: string) {
  await study.recordReview({
    card: { noteGuid, ord, deckId },
    expectedUpdatedAt: null,
    rating: 3,
    queueBefore: 'new',
    interval: 1,
    lastInterval: 0,
    durationMs: 3000,
    state: {
      phase: 'review',
      interday: true,
      remainingSteps: 0,
      due: new Date(Date.now() + 86_400_000).toISOString(),
      interval: 1,
      stability: 2,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      lastReview: new Date().toISOString(),
      suspended: false,
      leech: false,
    },
    bury: [],
    buriedUntil: null,
  });
}

describe('the priorities of the rows', () => {
  it('a row of before takes its card’s priority once the deck is read; one of 1 stays as it was', async () => {
    const study = localStudyRepository(null, { welcomeSeen: true });
    await answered(study, 'cloze-1', 1, '21');
    await answered(study, 'cloze-1', 0, '20');
    renderApp(DECK_PATH, { study });
    await waitFor(async () =>
      expect((await study.allCards()).map((c) => [c.noteGuid, c.ord, c.priority])).toEqual([
        ['cloze-1', 1, 3],
        ['cloze-1', 0, undefined],
      ]),
    );
  });
});
