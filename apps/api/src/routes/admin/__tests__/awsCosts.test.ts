// Tests for GET /api/admin/aws-costs (QV-F012).
import { describe, expect, it, vi } from 'vitest';
import { AwsCostsReport } from '@qv/schema';
import { createApp } from '../../../app';
import { memoryRepository } from '../../../adapters/memory/content';
import type { AwsCostsReader } from '../../../ports/awsCosts';
import { MediaSigner } from '../../../services/mediaSigner';

const AUTH = { Authorization: 'Bearer good-token' };
const EMPTY = {
  semesters: [],
  courses: [],
  assessments: [],
  notes: [],
  ankiNoteTypes: [],
  ankiPresets: [],
  ankiDecks: [],
  ankiNotes: [],
  quizzes: [],
};

function makeApp(reader?: AwsCostsReader | null) {
  return createApp({
    verifier: {
      verify: async (t) => (t === 'good-token' ? { id: 'admin-1', email: 'a@ug.uchile.cl' } : null),
    },
    admins: { isAdmin: async () => true },
    repository: memoryRepository(EMPTY),
    media: { get: async () => null },
    signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    ...(reader !== undefined ? { awsCostsReader: reader } : {}),
  });
}

describe('GET /api/admin/aws-costs', () => {
  it('returns AWS costs for administrators, 503 on error, and 404 when unconfigured', async () => {
    const sample: AwsCostsReport = {
      generatedAt: '2027-01-15T12:00:00.000Z',
      currency: 'USD',
      monthLabel: '2027-01',
      budgetUsd: 80,
      monthToDateUsd: 30,
      forecastUsd: 62,
      previousMonthUsd: 61,
      services: [{ service: 'Amazon EC2', amountUsd: 18 }],
    };
    const app = makeApp({ read: async () => sample });
    const res = await app.request('/api/admin/aws-costs', { headers: AUTH });
    expect(res.status).toBe(200);
    expect(AwsCostsReport.parse(await res.json())).toEqual(sample);

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = makeApp({ read: () => Promise.reject(new Error('ce down')) });
    expect((await failing.request('/api/admin/aws-costs', { headers: AUTH })).status).toBe(503);

    const unconfigured = makeApp();
    expect((await unconfigured.request('/api/admin/aws-costs', { headers: AUTH })).status).toBe(
      404,
    );
  });
});
