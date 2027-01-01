// Tests for the C12 material access middleware and path classifier.
import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { memoryAccessAudit } from '../../adapters/memory/accessAudit';
import { resolveDependencies } from '../../dependencies';
import type { AppEnv } from '../../env';
import { classifyMaterialPath, recordMaterialAccess } from '../materialAccess';

describe('classifyMaterialPath', () => {
  it('maps material endpoints to their kind and ignores non-material routes', () => {
    expect(classifyMaterialPath('/api/notes/traduccion')).toBe('note');
    expect(classifyMaterialPath('/api/decks/20')).toBe('deck');
    expect(classifyMaterialPath('/api/cards/guid/0')).toBe('card');
    expect(classifyMaterialPath('/api/anki/index/bio/c1/abc')).toBe('card');
    expect(classifyMaterialPath('/api/quizzes/c1')).toBe('quiz');
    expect(classifyMaterialPath('/api/plates/netter:123')).toBe('plate');
    expect(classifyMaterialPath('/api/media/cards/img.webp')).toBe('media');

    expect(classifyMaterialPath('/api/catalog')).toBeNull();
    expect(classifyMaterialPath('/api/plates/books')).toBeNull();
    expect(classifyMaterialPath('/api/plates/search')).toBeNull();
    expect(classifyMaterialPath('/api/health')).toBeNull();
  });
});

describe('recordMaterialAccess', () => {
  const depsWith = (userId: string | null) => {
    const audit = memoryAccessAudit();
    const deps = resolveDependencies({
      verifier: {
        verify: async () => (userId ? { id: userId, email: 'a@ug.uchile.cl' } : null),
      },
      repository: {} as never,
      media: { get: async () => null },
      signer: {} as never,
      accessAudit: audit,
    });
    return { deps, audit };
  };

  it('records 200 GET material hits for signed-in students and ignores preview, errors, POST, and anonymous', async () => {
    const { deps, audit } = depsWith('stu-1');
    const app = new Hono<AppEnv>();
    app.use('*', recordMaterialAccess(deps));
    app.get('/api/notes/ok', (c) => c.json({ ok: true }));
    app.get('/api/notes/missing', (c) => c.json({ ok: false }, 404));
    app.get('/api/notes/preview', (c) => {
      c.set('preview', true);
      return c.json({ ok: true });
    });
    app.post('/api/notes/ok', (c) => c.json({ ok: true }));
    app.get('/api/catalog', (c) => c.json({ ok: true }));

    const headers = { Authorization: 'Bearer tok' };
    await app.request('/api/notes/ok', { headers });
    await app.request('/api/notes/missing', { headers });
    await app.request('/api/notes/preview', { headers });
    await app.request('/api/notes/ok', { method: 'POST', headers });
    await app.request('/api/catalog', { headers });

    expect(audit.events).toHaveLength(1);
    expect(audit.events[0]).toMatchObject({ userId: 'stu-1', kind: 'note' });

    const anon = depsWith(null);
    const anonApp = new Hono<AppEnv>();
    anonApp.use('*', recordMaterialAccess(anon.deps));
    anonApp.get('/api/media/cards/a.webp', (c) => c.body('ok'));
    await anonApp.request('/api/media/cards/a.webp');
    expect(anon.audit.events).toHaveLength(0);
  });
});
