// Tests for the review list of the command line: what it asks each database, what blocks with and without the
// students' progress, and what it says when a source cannot be read. The databases and the store are replaced.
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import type { ReleaseAssessment, ReleaseFinding, ReleaseSummary } from '@qv/schema/release';
import { describe, expect, it, vi } from 'vitest';
import { CONTENT_SCRIPT, releaseCheck, usersScript } from '../releaseCheck';
import type { ReleaseCheckEnvironment } from '../releaseCheck';

const assessment: ReleaseAssessment = {
  id: 'ramo/certamen-1',
  courseId: 'ramo',
  courseName: 'Ramo de prueba',
  semester: 1,
  name: 'Certamen 1',
  suggestedDate: null,
  suggestedDateBefore: null,
  articles: { added: 0, removed: 0, content: 0, format: 0 },
  questions: {
    added: 0,
    removed: 0,
    answer: 0,
    noAnswer: 0,
    format: 0,
    moved: 0,
    keyChanged: 0,
    total: 0,
  },
  quizzes: [],
  cards: { added: 0, removed: 0, moved: 0, answer: 1, noAnswer: 0, format: 0, notes: 2 },
  decks: [],
  impactDecks: [],
};

const cloze = (key: string, code: string): ReleaseFinding => ({
  rule: 'cloze_signatures',
  assessmentId: assessment.id,
  key,
  detail: { code, before: { 0: 'a', 1: 'b' }, after: { 0: 'b', 1: 'a' } },
});

const summary = (o: Partial<ReleaseSummary> = {}): ReleaseSummary => ({
  fingerprint: 'f'.repeat(32),
  schemaVersion: CONTENT_SCHEMA_VERSION,
  unpublished: [],
  marks: [],
  catalog: [],
  noteTypes: [],
  presets: [],
  decks: [],
  assessments: [assessment],
  findings: [cloze('g1', 'T-PR-01-001'), cloze('g2', 'T-PR-01-002')],
  ...o,
});

const draft = (
  o: {
    summary?: ReleaseSummary;
    texts?: unknown[];
    media?: string[];
    announcement?: { title: string; body: string };
    browseIndexes?: { assessmentId: string; op: 'added' | 'removed' | 'changed' }[];
    curriculum?: { change: 'added' | 'changed' | 'removed' | null };
  } = {},
) =>
  JSON.stringify({
    summary: o.summary ?? summary(),
    browseIndexes: o.browseIndexes ?? null,
    plates: null,
    curriculum: o.curriculum ?? null,
    inputs: { texts: o.texts ?? [], media: o.media ?? [] },
    announcement: o.announcement ?? null,
  });

function environment(o: Partial<ReleaseCheckEnvironment> = {}) {
  const lines: string[] = [];
  const env: ReleaseCheckEnvironment = {
    content: async () => draft(),
    users: async () => '["g1"]',
    missingImages: async () => [],
    today: '2026-12-12',
    log: (line) => lines.push(line),
    ...o,
  };
  return { env, lines, text: () => lines.join('\n') };
}

describe('npm run release:check, the list', () => {
  it('blocks only the renumbered note somebody studied, and says the other one as a warning', async () => {
    const content = vi.fn(async () => draft());
    const users = vi.fn(async () => '["g1"]');
    const { env, text } = environment({ content, users });
    expect(await releaseCheck(env)).toBe(1);
    expect(content).toHaveBeenCalledWith(CONTENT_SCRIPT);
    expect(users).toHaveBeenCalledWith(usersScript(['g1', 'g2']));
    expect(text()).toMatchInlineSnapshot(`
      "Lista de revisión del borrador
      (0 imágenes, 0 textos nuevos y 2 notas que cambian)

      Impiden publicar:
        Huecos o máscaras renumerados (1)
          - T-PR-01-001: los huecos c1, c2 preguntan ahora lo que preguntaba otro número.

      Avisos:
        Huecos o máscaras renumerados que nadie ha estudiado (1)
          - T-PR-01-002: los huecos c1, c2 preguntan ahora lo que preguntaba otro número; nadie la ha estudiado, así que nadie pierde avance.

      Hay 1 regla que impide publicar."
    `);
  });

  it('with nobody having studied them, nothing blocks and it leaves 0', async () => {
    const { env, text } = environment({ users: async () => '[]' });
    expect(await releaseCheck(env)).toBe(0);
    expect(text()).not.toContain('Impiden publicar');
    expect(text()).toContain('Nada impide publicar. Las marcas a mano se revisan en el panel.');
  });

  it('without notes to ask about, does not read the users database', async () => {
    const users = vi.fn(async () => '[]');
    const { env } = environment({
      users,
      content: async () => draft({ summary: summary({ findings: [] }) }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(users).not.toHaveBeenCalled();
  });

  it('two or more rules that block are counted', async () => {
    const { env, text } = environment({
      users: async () => '["g1"]',
      missingImages: async () => ['cards/a.png'],
      content: async () => draft({ media: ['cards/a.png'] }),
    });
    expect(await releaseCheck(env)).toBe(1);
    expect(text()).toContain('Hay 2 reglas que impiden publicar.');
    expect(text()).toContain('Imágenes que faltan (1)');
  });

  it('the process phrases of the new texts are warnings, as in the panel', async () => {
    const { env, text } = environment({
      users: async () => '[]',
      content: async () =>
        draft({
          texts: [
            {
              kind: 'article',
              key: 'n1',
              assessmentId: assessment.id,
              label: 'Una clase',
              text: 'Esto se dedujo de la pauta.',
            },
          ],
        }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(text()).toContain('Frases de proceso o del calendario (1)');
  });

  it('a users database without studied_notes() says the migration is missing, and those rules wait', async () => {
    const { env, text } = environment({
      users: async () => {
        throw new Error('ERROR:  function public.studied_notes(text[]) does not exist');
      },
    });
    expect(await releaseCheck(env)).toBe(1);
    expect(text()).toContain('Sin revisar (cuentan como que impiden publicar):');
    expect(text()).toContain('Huecos o máscaras renumerados (2)');
    expect(text()).toContain('falta aplicarle la migración 20261212000400_studied_notes.sql');
    expect(text()).toContain(
      'Nada impide publicar de lo que se pudo revisar, pero faltó revisar algo.',
    );
  });

  it('any other failure reading the progress, or an answer that is not a list, is said as such', async () => {
    for (const [users, said] of [
      [
        async () => {
          throw new Error('falta USERS_DATABASE_URL');
        },
        'base de usuarios: falta USERS_DATABASE_URL',
      ],
      [async () => '{"a":1}', 'base de usuarios: la base de usuarios no dio una lista de notas'],
      [async () => '[1]', 'la base de usuarios no dio una lista de notas'],
      [vi.fn<() => Promise<string>>().mockRejectedValue('down'), 'base de usuarios: down'],
    ] as const) {
      const { env, text } = environment({ users });
      expect(await releaseCheck(env)).toBe(1);
      expect(text()).toContain(said);
    }
  });

  it('an image store that cannot be read leaves the images waiting', async () => {
    const { env, text } = environment({
      users: async () => '[]',
      content: async () => draft({ media: ['cards/a.png'] }),
      missingImages: async () => {
        throw new Error('faltan R2_BUCKET');
      },
    });
    expect(await releaseCheck(env)).toBe(1);
    expect(text()).toContain('Imágenes que faltan (0)');
    expect(text()).toContain('No pude revisar el almacén de imágenes: faltan R2_BUCKET');
  });

  it('without new images, does not ask the store, as the API', async () => {
    const missingImages = vi.fn(async () => {
      throw new Error('faltan R2_BUCKET');
    });
    const { env } = environment({ users: async () => '[]', missingImages });
    expect(await releaseCheck(env)).toBe(0);
    expect(missingImages).not.toHaveBeenCalled();
  });

  it('the announcement saved with the draft, after the list; an empty draft does not show it', async () => {
    const announcement = { title: 'Llegó la clase 14', body: 'Con su mazo.\nY su test.' };
    const { env, lines } = environment({
      users: async () => '[]',
      content: async () => draft({ announcement }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(lines.slice(-4)).toEqual([
      'Aviso guardado con el borrador (Publicaciones lo propone al publicar):',
      '  Llegó la clase 14',
      '    Con su mazo.',
      '    Y su test.',
    ]);
    const titleOnly = environment({
      users: async () => '[]',
      content: async () => draft({ announcement: { title: 'Solo título', body: '' } }),
    });
    await releaseCheck(titleOnly.env);
    expect(titleOnly.lines.at(-1)).toBe('  Solo título');
    const none = environment({ users: async () => '[]' });
    await releaseCheck(none.env);
    expect(none.text()).not.toContain('Aviso guardado');
  });

  it('a draft with nothing to announce does not show the saved announcement, as the panel does not propose it', async () => {
    const { env, text } = environment({
      users: async () => '[]',
      content: async () =>
        draft({
          summary: summary({ findings: [], assessments: [] }),
          browseIndexes: [{ assessmentId: assessment.id, op: 'changed' }],
          announcement: { title: 'Llegó la clase 14', body: '' },
        }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(text()).toContain('Lista de revisión del borrador');
    expect(text()).not.toContain('Aviso guardado');
  });

  it('a draft without changes says so and leaves 0', async () => {
    const empty = summary({ findings: [], assessments: [] });
    const { env, lines } = environment({
      content: async () =>
        draft({ summary: empty, announcement: { title: 'Nada que avisar', body: '' } }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(lines).toEqual(['El borrador no trae cambios: no hay nada que publicar.']);
  });

  it('a draft whose only change is the curriculum is not empty', async () => {
    const empty = summary({ findings: [], assessments: [] });
    const { env, text } = environment({
      content: async () => draft({ summary: empty, curriculum: { change: 'changed' } }),
    });
    expect(await releaseCheck(env)).toBe(0);
    expect(text()).not.toContain('no hay nada que publicar');
  });

  it('a content answer that is not the draft fails, so the command can say it could not read it', async () => {
    const { env } = environment({ content: async () => 'null' });
    await expect(releaseCheck(env)).rejects.toThrow();
  });
});

describe('the script for the users database', () => {
  it('only reads, 1000 notes per call, and quotes what it is given', () => {
    const guids = Array.from({ length: 1001 }, (_, i) => `g${String(i)}`);
    const script = usersScript([...guids, "o'k"]);
    expect(script.startsWith('begin read only;')).toBe(true);
    expect(script.match(/public\.studied_notes\(/g)).toHaveLength(2);
    expect(script).toContain(`"o''k"`);
  });
});
