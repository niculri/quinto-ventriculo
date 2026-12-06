// A made-up export of «Atlas anatomía» on disk for the importer's tests: the manifest and vocabulary in a content
// folder, and two books with their JSON and a few bytes as each image.
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const EXPORT_DIR = 'material/exportado';

const VOCABULARY = {
  $comment: 'de prueba',
  abbreviations: { n: 'nervio' },
  synonyms: [['proceso', 'apofisis']],
  optional: ['musculo'],
  exclusive: [['musculo'], ['hueso']],
  dropQualifiers: ['cortado'],
};

export const plateOf = (book: string, n: number, label: string) => ({
  id: `${book}:p-${n}`,
  slug: `p-${n}`,
  book,
  pdfPage: n + 10,
  printedPage: n,
  plateCode: null,
  title: `Lámina ${n}`,
  section: null,
  image: {
    full: `${book}/p-${n}.webp`,
    thumb: `${book}/p-${n}.thumb.webp`,
    width: 1000,
    height: 1400,
  },
  marks: [{ id: 0, kind: 'label', text: label, box: [0.1, 0.1, 0.2, 0.05] }],
  terms: [{ text: label, marks: [0], where: 'label', number: '1' }],
  stats: { del: 'exportador' },
  hash: 'del-exportador',
});

export const bookOf = (id: string) => ({
  id,
  title: `Atlas ${id}`,
  short: id,
  edition: null,
  subject: 'anatomia',
  language: 'es',
});

/** `<root>/content/plates/…` and `<root>/material/exportado/…`; returns the root. */
export async function platesRoot(
  books: Record<string, unknown[]> = {
    netter: [plateOf('netter', 1, 'Nervio uno'), plateOf('netter', 2, 'Apófisis dos')],
    rojas: [plateOf('rojas', 3, 'Mesonefros')],
  },
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'qv-plates-'));
  await mkdir(join(root, 'content/plates'), { recursive: true });
  await writeFile(
    join(root, 'content/plates/atlas-anatomia.json'),
    JSON.stringify({
      id: 'atlas-anatomia',
      title: 'Atlas',
      exportDir: EXPORT_DIR,
      books: Object.keys(books),
      synonyms: 'synonyms.json',
    }),
  );
  await writeFile(join(root, 'content/plates/synonyms.json'), JSON.stringify(VOCABULARY));
  await writeFile(join(root, 'content/catalog.json'), '{}');
  for (const [id, plates] of Object.entries(books)) {
    await mkdir(join(root, EXPORT_DIR, id), { recursive: true });
    await writeFile(
      join(root, EXPORT_DIR, `${id}.json`),
      JSON.stringify({ book: bookOf(id), plates }),
    );
    for (const p of plates as ReturnType<typeof plateOf>[]) {
      await writeFile(join(root, EXPORT_DIR, p.image.full), `full ${p.id}`);
      await writeFile(join(root, EXPORT_DIR, p.image.thumb), `thumb ${p.id}`);
    }
  }
  return root;
}
