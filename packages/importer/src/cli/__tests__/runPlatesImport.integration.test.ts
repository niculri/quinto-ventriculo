// `npm run import -- --only-plates`: the dry run writes the folder and prints what it did; the draft goes to the cloud.
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyPlatesReport } from '../../plates/types';
import { platesRoot } from '../../test/platesFixtures';

const cloud = vi.hoisted(() => ({ saved: [] as { schema: string; plates: number }[] }));

vi.mock('../../targets/CloudPlates', () => ({
  CloudPlates: {
    fromConfig: (_config: unknown, schema: string) => ({
      save: async (bundle: { plates: unknown[] }) => {
        cloud.saved.push({ schema, plates: bundle.plates.length });
        return { ...emptyPlatesReport(), booksRemoved: 1, catalogChanged: true };
      },
    }),
    fromPiecesConfig: (_config: unknown) => ({
      save: async (bundle: { plates: unknown[] }) => {
        cloud.saved.push({ schema: 'aws', plates: bundle.plates.length });
        return { ...emptyPlatesReport(), catalogChanged: true };
      },
    }),
  },
}));

const { platesSummary, runPlatesImport } = await import('../runPlatesImport');

let root = '';
let out: string[];
beforeEach(() => {
  out = [];
  cloud.saved.length = 0;
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void out.push(a.join(' ')));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe('runPlatesImport', () => {
  it('the dry run writes plates.json and its images, and says what it did', async () => {
    root = await platesRoot();
    const output = join(root, '.output');
    await runPlatesImport('folder', { content: join(root, 'content'), root, output });
    expect(JSON.parse(await readFile(join(output, 'plates.json'), 'utf8'))).toMatchObject({
      books: [{}, {}],
    });
    expect(out[0]).toMatch(
      /^3 láminas: 3 con cambios, 0 iguales, 0 quitadas\.\nLibros y vocabulario: con cambios/,
    );
  });

  it('the draft goes to the cloud and says where to review it', async () => {
    root = await platesRoot();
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
    await runPlatesImport('draft', {
      content: join(root, 'content'),
      root,
      output: join(root, 'x'),
    });
    expect(cloud.saved).toEqual([{ schema: 'draft', plates: 3 }]);
    expect(out[0]).toContain('(y 1 libros)');
    expect(out[1]).toMatch(/^Revisa y publica en https:\/\/.+\/admin\/releases$/);
  });

  it('uploads plates to AWS when target is aws', async () => {
    root = await platesRoot();
    for (const [k, v] of Object.entries({
      QV_AWS_SITE: 'https://www.quintoventriculo.cl',
      QV_IMPORT_KEY: 'secret-key',
      AWS_REGION: 'sa-west-1',
      QV_MEDIA_BUCKET: 'media-bucket',
    })) {
      vi.stubEnv(k, v);
    }
    await runPlatesImport('aws', {
      content: join(root, 'content'),
      root,
      output: join(root, 'x'),
    });
    expect(cloud.saved).toEqual([{ schema: 'aws', plates: 3 }]);
  });

  it('the summary', () => {
    expect(
      platesSummary(
        2,
        { ...emptyPlatesReport(), changed: ['a:1'], unchanged: 1, termsRefreshed: 7 },
        1.25,
      ),
    ).toBe(
      '2 láminas: 1 con cambios, 1 iguales, 0 quitadas.\n' +
        'Libros y vocabulario: iguales; términos al día: 7.\n' +
        'Imágenes: 0 subidas, 0 ya estaban.\n' +
        'Listo en 1.3 s.',
    );
  });
});
