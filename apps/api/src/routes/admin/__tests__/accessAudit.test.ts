// Tests for GET /api/admin/access-audit and authenticated media rate limiting (C12).
import { describe, expect, it, vi } from 'vitest';
import { AccessAuditReport } from '@qv/schema';
import type { AccessAuditReader } from '../../../ports/accessAudit';
import { createApp } from '../../../app';
import { memoryAccessAudit } from '../../../adapters/memory/accessAudit';
import { memoryRepository } from '../../../adapters/memory/content';
import { MediaSigner } from '../../../services/mediaSigner';

const NOW = Date.UTC(2027, 0, 1, 15, 0, 0);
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

function makeApp(opts: { admin?: boolean; reader?: AccessAuditReader | null }) {
  return createApp({
    verifier: {
      verify: async (t) => (t === 'good-token' ? { id: 'admin-1', email: 'a@ug.uchile.cl' } : null),
    },
    admins: { isAdmin: async () => opts.admin ?? true },
    repository: memoryRepository(EMPTY),
    media: { get: async () => null },
    signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    now: () => Math.floor(NOW / 1000),
    ...(opts.reader !== undefined ? { accessAuditReader: opts.reader } : {}),
  });
}

describe('GET /api/admin/access-audit', () => {
  it('returns the 7-day material download audit for administrators', async () => {
    const audit = memoryAccessAudit({ now: () => NOW, emails: { u1: 'u1@ug.uchile.cl' } });
    audit.record({ userId: 'u1', kind: 'note' });
    const app = makeApp({ reader: audit });

    const res = await app.request('/api/admin/access-audit', { headers: AUTH });
    expect(res.status).toBe(200);
    const body = AccessAuditReport.parse(await res.json());
    expect(body.top).toEqual([expect.objectContaining({ email: 'u1@ug.uchile.cl', last7d: 1 })]);
  });

  it('returns 503 when the audit reader fails and 404 when not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = makeApp({
      reader: { read: () => Promise.reject(new Error('db down')) },
    });
    expect((await failing.request('/api/admin/access-audit', { headers: AUTH })).status).toBe(503);

    const unconfigured = makeApp({});
    expect((await unconfigured.request('/api/admin/access-audit', { headers: AUTH })).status).toBe(
      404,
    );
  });
});
