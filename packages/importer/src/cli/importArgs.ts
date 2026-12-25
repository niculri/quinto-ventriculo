// The command line of `npm run import`: its help and the options, checked before anything is built or written.
import { parseArgs } from 'node:util';
import { NEWS_BODY_MAX, NEWS_TITLE_MAX, SuggestedAnnouncement } from '@qv/schema/release';
import { ImportError } from '../ImportError';
import { PRIVATE_FOLDER_NAME } from '../privateFolder';

const TARGET_CLOUD_GONE =
  '--target cloud ya no existe: el material va al borrador con --target draft y se publica desde ' +
  'Opciones → Publicaciones (el botón «Publicar», que también se puede deshacer). Ver docs/configuracion.md, ' +
  '«Publicar material».';

export const HELP = `Importa los apuntes y mazos de Anki publicados (content/ del repositorio privado) a la base de
contenido.

Uso: npm run import -- [opciones]

  --target folder|draft|aws
                           folder = modo seco en .output/ (por omisión); draft = el borrador
                           (esquema draft de Supabase + R2: no cambia lo que ven los alumnos;
                           se publica desde Opciones → Publicaciones); aws = cada ramo, apunte y
                           test como versión nueva de su pieza en el sitio de AWS (sin publicar
                           nada; los mazos, las láminas y la malla todavía no van)
  --output <carpeta>       carpeta del modo seco (por omisión, .output)
  --root <carpeta>         carpeta con el material (por omisión, la que contiene el repositorio)
  --content <carpeta>      content/ con el catálogo y los manifiestos (por omisión, QV_CONTENT_DIR o
                           content/ del repositorio privado, ${PRIVATE_FOLDER_NAME}/, junto a este)
  --assessment <id>        solo esa evaluación del catálogo (se puede repetir), p. ej.
                           biologia-celular/certamen-2: sus apuntes, mazos y tests; no toca ni
                           quita nada de otra
  --only <código>          solo ese apunte (se puede repetir); no toca los mazos
  --only-decks             solo los mazos de Anki (content/decks/); no toca los apuntes
  --only-tests             solo los tests de práctica (content/tests/); no toca apuntes ni mazos
  --only-plates            solo las láminas de «Atlas anatomía» (content/plates/); no toca nada más
  --only-curriculum        solo la malla de la carrera (content/curriculum.json); no toca nada más
  --reset-draft            con --target draft: antes, deja el borrador igual a lo publicado
                           (reset_draft; lo que tenía sin publicar se pierde)
  --announce-title "…"     con --target draft, junto a --announce-text: el aviso que Publicaciones
  --announce-text "…"      propone al publicar este borrador, en vez del automático (título de 1 a
                           ${String(NEWS_TITLE_MAX)} caracteres; texto de hasta ${String(NEWS_BODY_MAX)}, puede ir vacío: "").
                           Queda guardado hasta publicar o descartar el borrador; el último que
                           se guarda reemplaza al anterior. No va con --only-plates
  --allow-warnings         subir al borrador aunque haya avisos (p. ej., una imagen que falta)
  --cache <carpeta>        caché de las imágenes ya convertidas (por omisión, .cache/images)
  -h, --help               esta ayuda
`;

type ImportDestination = 'folder' | 'draft' | 'aws';

export interface ImportArgs {
  help: boolean;
  target: ImportDestination;
  output: string | undefined;
  root: string | undefined;
  content: string | undefined;
  cache: string | undefined;
  only: string[];
  assessments: string[];
  onlyDecks: boolean;
  onlyTests: boolean;
  onlyPlates: boolean;
  onlyCurriculum: boolean;
  allowWarnings: boolean;
  resetDraft: boolean;
  /** The announcement to save beside the draft, or null. */
  announcement: SuggestedAnnouncement | null;
}

export function parseImportArgs(argv?: string[]): ImportArgs {
  const { values } = parseArgs({
    ...(argv ? { args: argv } : {}),
    options: {
      target: { type: 'string', default: 'folder' },
      output: { type: 'string' },
      root: { type: 'string' },
      content: { type: 'string' },
      only: { type: 'string', multiple: true },
      assessment: { type: 'string', multiple: true },
      cache: { type: 'string' },
      'only-decks': { type: 'boolean' },
      'only-tests': { type: 'boolean' },
      'only-plates': { type: 'boolean' },
      'only-curriculum': { type: 'boolean' },
      'allow-warnings': { type: 'boolean' },
      'reset-draft': { type: 'boolean' },
      'announce-title': { type: 'string' },
      'announce-text': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const args = {
    help: values.help ?? false,
    output: values.output,
    root: values.root,
    content: values.content,
    cache: values.cache,
    only: values.only ?? [],
    assessments: values.assessment ?? [],
    onlyDecks: values['only-decks'] ?? false,
    onlyTests: values['only-tests'] ?? false,
    onlyPlates: values['only-plates'] ?? false,
    onlyCurriculum: values['only-curriculum'] ?? false,
    allowWarnings: values['allow-warnings'] ?? false,
    resetDraft: values['reset-draft'] ?? false,
  };
  if (args.help) return { ...args, target: 'folder', announcement: null };
  const target = targetOf(values.target, args);
  return {
    ...args,
    target,
    announcement: announcementOf(values['announce-title'], values['announce-text'], {
      target,
      onlyPlates: args.onlyPlates,
    }),
  };
}

function announcementOf(
  title: string | undefined,
  text: string | undefined,
  { target, onlyPlates }: { target: ImportDestination; onlyPlates: boolean },
): SuggestedAnnouncement | null {
  if (title === undefined && text === undefined) return null;
  if (title === undefined || text === undefined) {
    throw new ImportError('usage', '--announce-title y --announce-text van juntos.');
  }
  if (target !== 'draft') {
    throw new ImportError(
      'usage',
      '--announce-title y --announce-text van solo con --target draft.',
    );
  }
  if (onlyPlates) {
    throw new ImportError(
      'usage',
      '--announce-title y --announce-text no van con --only-plates: un aviso es de apuntes, mazos o tests.',
    );
  }
  const parsed = SuggestedAnnouncement.safeParse({ title, body: text });
  if (!parsed.success) {
    throw new ImportError(
      'usage',
      `El aviso necesita un título de 1 a ${String(NEWS_TITLE_MAX)} caracteres y un texto de hasta ${String(NEWS_BODY_MAX)}.`,
    );
  }
  return parsed.data;
}

function targetOf(
  target: string | undefined,
  args: Pick<
    ImportArgs,
    | 'only'
    | 'onlyDecks'
    | 'onlyTests'
    | 'onlyPlates'
    | 'onlyCurriculum'
    | 'resetDraft'
    | 'assessments'
  >,
): ImportDestination {
  if (
    [args.only.length, args.onlyDecks, args.onlyTests, args.onlyPlates, args.onlyCurriculum].filter(
      Boolean,
    ).length > 1
  ) {
    throw new ImportError(
      'usage',
      '--only, --only-decks, --only-tests, --only-plates y --only-curriculum no se pueden usar juntos.',
    );
  }
  if (args.onlyCurriculum && args.assessments.length) {
    throw new ImportError(
      'usage',
      '--only-curriculum no va con --assessment: la malla es de toda la carrera.',
    );
  }
  if (args.onlyPlates && args.assessments.length) {
    throw new ImportError(
      'usage',
      '--only-plates no va con --assessment: las láminas no son de una evaluación.',
    );
  }
  if (target === 'cloud') throw new ImportError('usage', TARGET_CLOUD_GONE);
  if (target !== 'folder' && target !== 'draft' && target !== 'aws') {
    throw new ImportError('usage', `Destino desconocido: ${String(target)} (folder, draft o aws).`);
  }
  if (args.resetDraft && target !== 'draft') {
    throw new ImportError('usage', '--reset-draft va solo con --target draft.');
  }
  if (target === 'aws' && (args.onlyDecks || args.onlyPlates || args.onlyCurriculum)) {
    throw new ImportError(
      'usage',
      '--target aws sube ramos, apuntes y tests: los mazos, las láminas y la malla todavía no van.',
    );
  }
  return target;
}
