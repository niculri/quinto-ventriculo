// Tests siteSettingsReader caching and invalidation while a read is in flight, plus admin body limits in createApp.
import { describe, expect, it } from 'vitest';
import { memoryRepository } from '../../adapters/memory/content';
import { createApp } from '../../app';
import type { Dependencies } from '../../dependencies';
import { MediaSigner } from '../mediaSigner';
import { siteSettingsReader } from '../siteSettings';

describe('siteSettingsReader', () => {
  it('does not re-cache an in-flight read after forget() is called', async () => {
    let resolveFirst!: (value: {
      hideEmptySemesters: boolean;
      hiddenCourses: string[];
      updatedAt: null;
      updatedBy: null;
    }) => void;
    let calls = 0;
    const deps = {
      configured: { settings: true },
      settingsTtl: 60_000,
      settings: {
        get: () => {
          calls += 1;
          if (calls === 1) {
            return new Promise((resolve) => {
              resolveFirst = resolve;
            });
          }
          return Promise.resolve({
            hideEmptySemesters: true,
            hiddenCourses: ['fisica'],
            updatedAt: null,
            updatedBy: null,
          });
        },
      },
    } as unknown as Dependencies;

    const reader = siteSettingsReader(deps);
    const first = reader.read();
    reader.forget();
    resolveFirst({
      hideEmptySemesters: false,
      hiddenCourses: [],
      updatedAt: null,
      updatedBy: null,
    });
    expect((await first)?.hideEmptySemesters).toBe(false);
    expect((await reader.read())?.hideEmptySemesters).toBe(true);
    expect(calls).toBe(2);
  });
});

describe('admin bodyLimit', () => {
  it('rejects oversized bodies on /api/admin/* with 413', async () => {
    const app = createApp({
      verifier: { verify: async () => null },
      repository: memoryRepository({
        semesters: [],
        courses: [],
        assessments: [],
        notes: [],
        ankiNoteTypes: [],
        ankiPresets: [],
        ankiDecks: [],
        ankiNotes: [],
        quizzes: [],
      }),
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    });
    const res = await app.request('/api/admin/site-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pad: 'x'.repeat(300 * 1024) }),
    });
    expect(res.status).toBe(413);
  });
});
