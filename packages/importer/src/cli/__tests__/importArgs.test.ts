// Tests the command line of `npm run import`: what it takes by default and what it refuses before building anything.
import { afterEach, describe, expect, it } from 'vitest';
import { ImportError } from '../../ImportError';
import { HELP, parseImportArgs } from '../importArgs';

const usageError = (...args: string[]) => {
  try {
    parseImportArgs(args);
  } catch (e) {
    return e instanceof ImportError ? { kind: e.kind, message: e.message } : e;
  }
  return null;
};

describe('parseImportArgs', () => {
  it('takes every kind and the dry-run folder by default', () => {
    expect(parseImportArgs([])).toMatchObject({
      help: false,
      target: 'folder',
      only: [],
      assessments: [],
      onlyDecks: false,
      onlyTests: false,
      onlyPlates: false,
      onlyCurriculum: false,
      allowWarnings: false,
      resetDraft: false,
      announcement: null,
    });
  });

  it('the suggested announcement: both options, only to the draft, with the limits of an announcement', () => {
    const announce = (title: string, text: string) => [
      '--announce-title',
      title,
      '--announce-text',
      text,
    ];
    expect(
      parseImportArgs(['--target', 'draft', ...announce('  Clase 14 ', ' Con su mazo. ')]),
    ).toMatchObject({ announcement: { title: 'Clase 14', body: 'Con su mazo.' } });
    expect(parseImportArgs(['--target', 'draft', ...announce('Clase 14', '')])).toMatchObject({
      announcement: { title: 'Clase 14', body: '' },
    });
    expect(usageError('--target', 'draft', '--announce-title', 'Clase 14')).toEqual({
      kind: 'usage',
      message: '--announce-title y --announce-text van juntos.',
    });
    expect(usageError('--target', 'draft', '--announce-text', 'x')).toMatchObject({
      kind: 'usage',
    });
    expect(usageError(...announce('Clase 14', ''))).toEqual({
      kind: 'usage',
      message: '--announce-title y --announce-text van solo con --target draft.',
    });
    expect(usageError('--target', 'draft', '--only-plates', ...announce('Atlas', ''))).toEqual({
      kind: 'usage',
      message:
        '--announce-title y --announce-text no van con --only-plates: un aviso es de apuntes, mazos o tests.',
    });
    for (const [title, text] of [
      ['   ', ''],
      ['x'.repeat(161), ''],
      ['x', 'y'.repeat(1001)],
    ] as const) {
      expect(usageError('--target', 'draft', ...announce(title, text))).toEqual({
        kind: 'usage',
        message: 'El aviso necesita un título de 1 a 160 caracteres y un texto de hasta 1000.',
      });
    }
  });

  it('reads the options, and repeats --only and --assessment', () => {
    const args = parseImportArgs([
      '--target',
      'draft',
      '--only',
      'AP-1',
      '--only',
      'AP-2',
      '--assessment',
      'a/b',
      '--reset-draft',
      '--allow-warnings',
      '--cache',
      'c',
    ]);
    expect(args).toMatchObject({
      target: 'draft',
      only: ['AP-1', 'AP-2'],
      assessments: ['a/b'],
      resetDraft: true,
      allowWarnings: true,
      cache: 'c',
    });
  });

  it('--help answers before anything is checked', () => {
    expect(parseImportArgs(['--help', '--target', 'nada'])).toMatchObject({ help: true });
  });

  it('refuses what cannot go together, as an error of usage', () => {
    expect(usageError('--only', 'AP-1', '--only-decks')).toEqual({
      kind: 'usage',
      message:
        '--only, --only-decks, --only-tests, --only-plates y --only-curriculum no se pueden usar juntos.',
    });
    expect(usageError('--reset-draft')).toEqual({
      kind: 'usage',
      message: '--reset-draft va solo con --target draft.',
    });
    expect(usageError('--target', 'public')).toEqual({
      kind: 'usage',
      message: 'Destino desconocido: public (folder, draft o aws).',
    });
  });

  it('--target aws takes everything but the plates', () => {
    for (const only of ['--only-tests', '--only-decks', '--only-curriculum']) {
      expect(parseImportArgs(['--target', 'aws', only])).toMatchObject({ target: 'aws' });
    }
    expect(parseImportArgs(['--target', 'aws', '--only-plates'])).toMatchObject({
      target: 'aws',
      onlyPlates: true,
    });
  });

  it('--only-plates goes alone and not by assessment', () => {
    expect(parseImportArgs(['--only-plates', '--target', 'draft'])).toMatchObject({
      onlyPlates: true,
      target: 'draft',
    });
    expect(usageError('--only-plates', '--only-tests')).toMatchObject({ kind: 'usage' });
    expect(usageError('--only-plates', '--assessment', 'a/b')).toEqual({
      kind: 'usage',
      message: '--only-plates no va con --assessment: las láminas no son de una evaluación.',
    });
    expect(HELP).toContain('--only-plates');
  });

  it('--only-curriculum goes alone, not by assessment, and may bring its announcement', () => {
    expect(
      parseImportArgs([
        '--only-curriculum',
        '--target',
        'draft',
        '--announce-title',
        'Malla',
        '--announce-text',
        '',
      ]),
    ).toMatchObject({ onlyCurriculum: true, announcement: { title: 'Malla', body: '' } });
    expect(usageError('--only-curriculum', '--only-plates')).toMatchObject({ kind: 'usage' });
    expect(usageError('--only-curriculum', '--assessment', 'a/b')).toEqual({
      kind: 'usage',
      message: '--only-curriculum no va con --assessment: la malla es de toda la carrera.',
    });
    expect(HELP).toContain('--only-curriculum');
  });

  it('the target that went away says where publishing is now, not just that it is unknown', () => {
    const error = usageError('--target', 'cloud') as { kind: string; message: string };
    expect(error.kind).toBe('usage');
    expect(error.message).toContain('--target draft');
    expect(usageError('--only-decks', '--only-tests')).toMatchObject({ kind: 'usage' });
  });

  it('a draft target with --reset-draft is allowed, and the help lists every option', () => {
    expect(parseImportArgs(['--target', 'draft', '--reset-draft'])).toMatchObject({
      target: 'draft',
      resetDraft: true,
    });
    for (const option of [
      '--target',
      '--only-decks',
      '--only-tests',
      '--reset-draft',
      '--announce-title',
      '--announce-text',
      '--allow-warnings',
      '--cache',
    ]) {
      expect(HELP).toContain(option);
    }
  });

  describe('without arguments of its own', () => {
    const argv = process.argv;
    afterEach(() => {
      process.argv = argv;
    });

    it('it reads the command line of the process', () => {
      process.argv = ['node', 'import', '--target', 'draft', '--assessment', 'a/b'];
      expect(parseImportArgs()).toMatchObject({ target: 'draft', assessments: ['a/b'] });
    });
  });
});
