// Tests what «Publicaciones» reads: the checks of the texts and images come in one call, the impact goes 300 decks per
// call, and nothing is asked before there is a draft.
import { QueryClient } from '@tanstack/react-query';
import type { DeckImpact } from '@qv/schema';
import { describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../../../../test/fakes/api';
import { RELEASE_OVERVIEW } from '../../../../test/releases';
import { localAdminRepository } from '../repository';
import { checksQuery, impactQuery } from '../releases';

describe('the checks of the draft', () => {
  it('come in one call, as the Worker gives them', async () => {
    const result = {
      phrases: [
        {
          key: 'dos',
          assessmentId: 'a',
          label: 'dos',
          rule: 'deduced',
          snippet: 'se dedujo de la pauta',
        },
      ],
      missingImages: ['b.png'],
    };
    const releaseChecks = vi.fn(async () => result);
    const out = await new QueryClient().query(checksQuery(fakeApi({ releaseChecks }), 'fp'));
    expect(releaseChecks).toHaveBeenCalledTimes(1);
    expect(out).toEqual(result);
  });

  it('are not asked without a draft', () => {
    expect(checksQuery(fakeApi(), undefined).enabled).toBe(false);
  });
});

describe('the impact of the decks', () => {
  const impact = (deckId: string): DeckImpact => ({
    deckId,
    studentsSeen: 1,
    cardsSeen: 2,
    studentsActive: 0,
  });

  it('asks 300 decks at a time and keeps each by its id', async () => {
    const admin = localAdminRepository({ admin: true });
    const deckImpact = vi
      .spyOn(admin, 'deckImpact')
      .mockImplementation(async (ids) => ids.map(impact));
    const ids = Array.from({ length: 601 }, (_, i) => String(i));
    const out = await new QueryClient().query(impactQuery(admin, RELEASE_OVERVIEW, ids));
    expect(deckImpact.mock.calls.map(([batch]) => batch.length)).toEqual([300, 300, 1]);
    expect(out.size).toBe(601);
    expect(out.get('600')).toEqual(impact('600'));
  });

  it('is not asked without a draft or without decks', () => {
    const admin = localAdminRepository({ admin: true });
    expect(impactQuery(admin, undefined, ['1']).enabled).toBe(false);
    expect(impactQuery(admin, RELEASE_OVERVIEW, []).enabled).toBe(false);
    expect(impactQuery(admin, RELEASE_OVERVIEW, ['1']).enabled).toBe(true);
  });
});
