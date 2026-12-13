// The demo's «Atlas anatomía»: the plates of a dry run (`<folder>/plates.json`) or, with QV_DEMO_PLATES=private, the
// private export, saved by the importer in a content database in PGlite and searched with the real SQL.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { databaseFrom, migratedDatabase, migrationsText, serviceRpc } from '@qv/db/migrated';
import { CloudPlates, buildPlates, privateMaterial, readPlates } from '@qv/importer';
import type { PlatesBundle, ProcessedImage } from '@qv/importer';
import { PlateBook } from '@qv/schema/plates';
import type { MediaStore } from '../ports/media';
import type { PlateRepository } from '../ports/plates';

type Env = Record<string, string | undefined>;
type Database = Awaited<ReturnType<typeof migratedDatabase>>;

interface DemoPlates {
  repository: PlateRepository;
  /** The images of the private export; those of a dry run are already in the folder's media. */
  media: MediaStore | null;
}

async function sourceOf(folder: string, env: Env) {
  if (env.QV_DEMO_PLATES === 'private') {
    const found = privateMaterial(env);
    if (!found.content) throw new Error(`QV_DEMO_PLATES=private: ${found.skipReason}`);
    return buildPlates(await readPlates(found.content, found.root));
  }
  const text = await readFile(join(folder, 'plates.json'), 'utf8').catch(() => null);
  return text === null ? null : { bundle: JSON.parse(text) as PlatesBundle, media: null };
}

const answer =
  <T>(value: T) =>
  () =>
    Promise.resolve(value);

/** To the importer each image is already uploaded: the demo serves them from where they are (the folder, the export). */
const SERVED_IN_PLACE = { has: answer(true), put: answer(undefined) };

/**
 * The content database with the plates. Saving the real atlases takes a minute or two, so the database is kept in the
 * system's temporary folder, under a name that changes with the migrations and the plates. Several servers can start at
 * once: each writes its own file and renames it, and a kept file that does not open is made again.
 */
async function databaseWith(bundle: PlatesBundle): Promise<Database> {
  const key = createHash('sha256')
    .update(migrationsText('content'))
    .update(
      JSON.stringify([bundle.vocabulary.hash, bundle.books, bundle.plates.map((p) => p.hash)]),
    )
    .digest('hex')
    .slice(0, 24);
  const folder = join(tmpdir(), 'qv-demo-plates');
  const file = join(folder, `${key}.tar`);
  const kept = await readFile(file).catch(() => null);
  const restored = kept && (await databaseFrom(new Blob([kept])).catch(() => null));
  if (restored) return restored;
  const db = await migratedDatabase('content');
  await new CloudPlates({ db: serviceRpc(() => db, []), store: SERVED_IN_PLACE }).save(
    bundle,
    new Map(),
  );
  await mkdir(folder, { recursive: true });
  const part = `${file}.${randomUUID()}.part`;
  await writeFile(part, new Uint8Array(await (await db.dumpDataDir('none')).arrayBuffer()));
  await rename(part, file);
  return db;
}

async function call(db: Database, sql: string, params: unknown[]): Promise<string | null> {
  const r = await db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    return tx.query<{ r: string | null }>(sql, params);
  });
  return r.rows[0]?.r ?? null;
}

/** `plate_books()` and `search_plates()` always give a value; `plate_detail()`, null for a plate that is not there. */
function repositoryOn(ready: Promise<Database>): PlateRepository {
  return {
    books: async () =>
      PlateBook.array().parse(
        JSON.parse(String(await call(await ready, 'select public.plate_books()::text as r', []))),
      ),
    searchJson: async (p) =>
      String(
        await call(await ready, 'select public.search_plates($1, $2, $3, $4, $5, $6)::text as r', [
          p.query,
          p.books.length ? p.books : null,
          p.subject,
          p.after,
          p.limit,
          p.literal,
        ]),
      ),
    plateJson: async (id) => call(await ready, 'select public.plate_detail($1)::text as r', [id]),
    updating: async () =>
      (await call(await ready, `select public.plates_status() ->> 'updating' as r`, [])) === 'true',
  };
}

function exportMedia(media: Map<string, ProcessedImage>): MediaStore {
  return {
    async get(key) {
      const image = media.get(key);
      return image ? { body: await image.read(), contentType: image.contentType } : null;
    },
  };
}

/** Null without plates: the demo keeps the empty atlas. The database is made in the background. */
export async function demoPlates(
  folder: string,
  env: Env = process.env,
): Promise<DemoPlates | null> {
  const source = await sourceOf(folder, env);
  if (!source) return null;
  const ready = databaseWith(source.bundle);
  ready.catch((error: unknown) => {
    console.error('Atlas anatomía (demo):', error);
  });
  return {
    repository: repositoryOn(ready),
    media: source.media ? exportMedia(source.media) : null,
  };
}
