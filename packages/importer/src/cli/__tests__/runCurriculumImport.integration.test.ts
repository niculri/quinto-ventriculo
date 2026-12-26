// `npm run import -- --only-curriculum`: the dry run writes the folder; the draft goes to save_curriculum(); the site in AWS
// gets it as a piece.
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculumContent } from '../../test/curriculumFixtures';

const sent = vi.hoisted(() => ({ calls: [] as { schema: string; fn: string }[] }));

vi.mock('../../targets/contentDatabase', () => ({
  contentDatabase: (_config: unknown, schema: string) => ({
    rpc: (fn: string) => {
      sent.calls.push({ schema, fn });
      return Promise.resolve({ data: false, error: null });
    },
  }),
}));

const { curriculumSummary, runCurriculumImport } = await import('../runCurriculumImport');

let content = '';
let out: string[];
beforeEach(async () => {
  out = [];
  sent.calls.length = 0;
  content = await curriculumContent();
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void out.push(a.join(' ')));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(content, { recursive: true, force: true });
});

describe('runCurriculumImport', () => {
  it('the dry run writes curriculum.json and says it changed', async () => {
    const output = join(content, '.output');
    await runCurriculumImport('folder', { content, output });
    expect(JSON.parse(await readFile(join(output, 'curriculum.json'), 'utf8'))).toMatchObject({
      courses: [{ id: 'anatomia-1' }, {}, {}],
    });
    expect(out).toEqual(['Malla: 3 ramos, con cambios.']);
  });

  it('the draft goes to the draft schema and says where to review it', async () => {
    for (const [k, v] of Object.entries({
      CONTENT_SUPABASE_URL: 'https://content.example.test',
      CONTENT_SERVICE_ROLE_KEY: 'service',
      R2_ACCOUNT_ID: 'cuenta',
      R2_ACCESS_KEY_ID: 'id',
      R2_SECRET_ACCESS_KEY: 'secreto',
      R2_BUCKET: 'balde',
    })) {
      vi.stubEnv(k, v);
    }
    await runCurriculumImport('draft', { content, output: join(content, '.output') });
    expect(sent.calls).toEqual([{ schema: 'draft', fn: 'save_curriculum' }]);
    expect(out[0]).toBe(curriculumSummary(3, false));
    expect(out[1]).toMatch(/^Revisa y publica en /);
  });

  it('the site in AWS gets it as a piece', async () => {
    vi.stubEnv('QV_AWS_SITE', 'https://sitio.test');
    vi.stubEnv('QV_IMPORT_KEY', 'clave');
    vi.stubEnv('AWS_REGION', 'sa-west-1');
    vi.stubEnv('QV_MEDIA_BUCKET', 'fotos');
    const state = { created: false, status: 'ready', summary: null, warnings: [] };
    const fetched = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        Response.json({ item: 'curriculum:malla', version: 1, ...state }),
      );
    await runCurriculumImport('aws', { content, output: join(content, '.output') });
    const [url, request] = fetched.mock.calls[0]!;
    expect(url).toBe('https://sitio.test/api/import/items/curriculum%3Amalla/versions');
    expect(JSON.parse(request!.body as string)).toMatchObject({
      kind: 'curriculum',
      document: { id: 'malla', curriculum: { courses: [{ id: 'anatomia-1' }, {}, {}] } },
    });
    expect(out).toContain(curriculumSummary(3, false));
  });
});
