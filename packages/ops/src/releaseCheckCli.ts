// `npm run release:check`: runs releaseCheck.ts with psql on the two databases and the image store in R2, each
// setting from the shell or from `.env.cloud` at the repository's root. It only reads.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { r2Media } from '@qv/importer';
import { MediaKey } from '@qv/schema/http';
import { envFileValue } from './deploySchema';
import { runPsql } from './psql';
import { releaseCheck } from './releaseCheck';
import { repositoryRoot } from './repositoryRoot';

const USAGE = `Uso: npm run release:check

Arma la lista de revisión del borrador como el panel «Publicaciones», sin escribir ni publicar nada:
  CONTENT_DATABASE_URL   la base de contenido (el borrador, sus textos y sus imágenes)
  USERS_DATABASE_URL     la base de usuarios (quién estudió las notas que cambian)
  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET   el almacén de imágenes
Cada una se lee del entorno o de .env.cloud. Deja 0 si nada impide publicar, 1 si algo lo impide o no se pudo
revisar y 2 si no pudo leer el borrador. Las marcas a mano no cuentan: se revisan en el panel.`;

/** HEAD requests at once against the store. */
const CONCURRENCY = 16;

const envFile = await readFile(join(repositoryRoot(), '.env.cloud'), 'utf8').catch(() => null);
function setting(name: string): string | null {
  const fromShell = process.env[name];
  if (fromShell) return fromShell;
  return envFile === null ? null : envFileValue(envFile, name);
}

function database(name: string) {
  const url = setting(name);
  if (!url) throw new Error(`falta ${name}`);
  return url;
}

async function missingImages(keys: readonly string[]): Promise<string[]> {
  const names = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'];
  const lacking = names.filter((n) => !setting(n));
  if (lacking.length) throw new Error(`faltan ${lacking.join(', ')}`);
  const [r2AccountId, r2AccessKeyId, r2SecretAccessKey, r2Bucket] = names.map((n) => setting(n)!);
  const store = r2Media({
    contentUrl: '',
    contentServiceKey: '',
    r2AccountId: r2AccountId!,
    r2AccessKeyId: r2AccessKeyId!,
    r2SecretAccessKey: r2SecretAccessKey!,
    r2Bucket: r2Bucket!,
  });
  const unique = [...new Set(keys)];
  const missing = new Set(unique.filter((k) => !MediaKey.safeParse(k).success));
  const asked = unique.filter((k) => !missing.has(k));
  let next = 0;
  const worker = async () => {
    while (next < asked.length) {
      const key = asked[next++]!;
      if (!(await store.has(key))) missing.add(key);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, asked.length) }, worker));
  return unique.filter((k) => missing.has(k));
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
} else if (args.length) {
  console.error(`No entiendo «${args[0]!}».\n\n${USAGE}`);
  process.exitCode = 2;
} else {
  try {
    process.exitCode = await releaseCheck({
      content: (script) => runPsql(database('CONTENT_DATABASE_URL'), script),
      users: (script) => runPsql(database('USERS_DATABASE_URL'), script),
      missingImages,
      today: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date()),
      log: (line) => console.log(line),
    });
  } catch (e) {
    console.error(`No pude leer el borrador: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 2;
  }
}
