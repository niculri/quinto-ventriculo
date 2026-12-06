// Writes the made-up «Atlas anatomía» of the e2e content (apps/web/e2e/content): a few drawings of our own with labels,
// numbers and an abbreviation, as the dry run leaves them. Run it after changing them: `npx tsx packages/importer/scripts/e2ePlates.ts`.
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { PlateMark } from '@qv/schema/plates';
import { hash } from '../src/bundle/hash';
import type { ProcessedImage } from '../src/media/images';
import type { ImportedPlate, PlatesBundle } from '../src/plates/types';
import { FolderPlates } from '../src/targets/FolderPlates';

const CONTENT = join(resolve(import.meta.dirname, '../../..'), 'apps/web/e2e/content');
const W = 1000;
const H = 1300;
const FONT = 30;

type Term = ImportedPlate['terms'][number];

/** A label at (x, y) (its text's left and baseline) with a line to the point it names. */
interface Label {
  text: string;
  at: [number, number];
  to: [number, number];
  lang?: string;
  drawn?: false;
}
/** A number or an abbreviation on the drawing, named in the legend below it. */
interface Key {
  kind: 'number' | 'abbr';
  text: string;
  name: string;
  at: [number, number];
}
interface Drawing {
  id: string;
  title: string;
  page: number;
  code?: string;
  shapes: string;
  labels: Label[];
  keys?: Key[];
}

const textWidth = (t: string) => t.length * FONT * 0.52;
const box = (x: number, y: number, w: number, h: number): PlateMark['box'] => [
  Math.round((x / W) * 1e4) / 1e4,
  Math.round((y / H) * 1e4) / 1e4,
  Math.round((w / W) * 1e4) / 1e4,
  Math.round((h / H) * 1e4) / 1e4,
];
const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function marksOf(d: Drawing) {
  const marks: PlateMark[] = [];
  const terms: Term[] = [];
  const svg: string[] = [];
  for (const l of d.labels) {
    const id = marks.length;
    const [x, y] = l.at;
    marks.push({
      id,
      kind: 'label',
      text: l.text,
      box: box(x - 4, y - FONT, textWidth(l.text) + 8, FONT + 10),
      ...(l.drawn === false ? { drawn: false as const } : {}),
    });
    terms.push({ text: l.text, place: 'label', marks: [id], ...(l.lang ? { lang: l.lang } : {}) });
    const end = x > l.to[0] ? x - 8 : x + textWidth(l.text) + 8;
    svg.push(
      `<line x1="${end}" y1="${y - 10}" x2="${l.to[0]}" y2="${l.to[1]}" stroke="#333" stroke-width="2"/>`,
    );
    if (l.drawn !== false) svg.push(`<text x="${x}" y="${y}">${escape(l.text)}</text>`);
  }
  let legendY = H - 40 - (d.keys?.length ?? 0) * 44;
  for (const k of d.keys ?? []) {
    const id = marks.length;
    const [x, y] = k.at;
    const w = textWidth(k.text) + 8;
    marks.push({ id, kind: k.kind, text: k.text, box: box(x - 4, y - FONT, w, FONT + 8) });
    svg.push(`<text x="${x}" y="${y}" font-weight="bold">${escape(k.text)}</text>`);
    const line = `${k.text} ${k.name}`;
    marks.push({
      id: id + 1,
      kind: 'legend',
      text: line,
      box: box(56, legendY - FONT, textWidth(line) + 8, FONT + 10),
    });
    svg.push(`<text x="60" y="${legendY}">${escape(line)}</text>`);
    terms.push({
      text: k.name,
      place: k.kind === 'abbr' ? 'abbr' : 'legend',
      marks: [id, id + 1],
      ...(k.kind === 'number' ? { number: k.text } : { abbr: k.text }),
    });
    legendY += 44;
  }
  marks.push({
    id: marks.length,
    kind: 'title',
    text: d.title,
    box: box(60, 30, textWidth(d.title), 44),
  });
  terms.push({ text: d.title, place: 'title', marks: [marks.length - 1] });
  svg.unshift(`<text x="60" y="66" font-size="38" font-weight="bold">${escape(d.title)}</text>`);
  return { marks, terms, svg: svg.join('') };
}

const DRAWINGS: Drawing[] = [
  {
    id: 'atlas:p-1',
    title: 'Cuello, vista anterior',
    page: 1,
    code: 'P-1',
    shapes: `<ellipse cx="500" cy="620" rx="190" ry="330" fill="#f3d9c7" stroke="#a0644a" stroke-width="4"/>
      <path d="M430 330 C 420 600, 440 820, 430 1000" stroke="#c0392b" stroke-width="22" fill="none"/>
      <path d="M560 330 C 575 600, 560 820, 570 1000" stroke="#2c5aa0" stroke-width="26" fill="none"/>
      <path d="M495 330 C 505 600, 490 820, 500 1000" stroke="#d4ac0d" stroke-width="8" fill="none"/>`,
    labels: [
      { text: 'Arteria carótida común', at: [40, 420], to: [430, 520] },
      { text: 'Vena yugular interna', at: [640, 480], to: [568, 560] },
      { text: 'Nervio frénico', at: [640, 760], to: [500, 780] },
    ],
  },
  {
    id: 'atlas:p-2',
    title: 'Hombro, vista posterior',
    page: 2,
    code: 'P-2',
    shapes: `<path d="M200 360 Q 500 240 800 360 L 760 900 Q 500 980 240 900 Z" fill="#f0c9b3" stroke="#8e4b32" stroke-width="4"/>
      <path d="M300 560 Q 500 520 700 600 L 680 700 Q 500 650 320 660 Z" fill="#d98c6c" stroke="#8e4b32" stroke-width="3"/>
      <path d="M260 380 Q 520 330 760 400 L 740 480 Q 500 430 280 470 Z" fill="#e3a58a" stroke="#8e4b32" stroke-width="3"/>`,
    labels: [
      { text: 'Músculo deltoides', at: [540, 300], to: [520, 410] },
      { text: 'Músculo redondo mayor', at: [80, 1000], to: [480, 620], drawn: false },
    ],
    keys: [
      { kind: 'number', text: '1', name: 'Nervio axilar', at: [380, 520] },
      { kind: 'number', text: '2', name: 'Arteria circunfleja humeral posterior', at: [610, 520] },
    ],
  },
  {
    id: 'atlas:p-3',
    title: 'Dorso, músculos superficiales',
    page: 3,
    code: 'P-3',
    shapes: `<path d="M260 260 L 740 260 L 700 1000 L 300 1000 Z" fill="#f3d9c7" stroke="#8e4b32" stroke-width="4"/>
      <path d="M300 520 Q 500 600 700 520 L 680 900 Q 500 980 320 900 Z" fill="#d98c6c" stroke="#8e4b32" stroke-width="3"/>
      <ellipse cx="380" cy="420" rx="70" ry="40" fill="#c97a5c" stroke="#8e4b32" stroke-width="3"/>`,
    labels: [
      { text: 'Teres major', at: [60, 360], to: [360, 420], lang: 'la' },
      { text: 'Latissimus dorsi', at: [620, 1080], to: [560, 800], lang: 'la' },
    ],
  },
  {
    id: 'esquemas:p-4',
    title: 'Tórax, mediastino superior',
    page: 4,
    shapes: `<rect x="250" y="260" width="500" height="700" rx="120" fill="#eef2f7" stroke="#5d6d7e" stroke-width="4"/>
      <path d="M430 300 L 430 900" stroke="#2c5aa0" stroke-width="40"/>
      <path d="M560 300 C 600 500, 520 700, 580 900" stroke="#d4ac0d" stroke-width="8" fill="none"/>`,
    labels: [
      { text: 'Nervio frénico derecho', at: [620, 420], to: [575, 520] },
      { text: 'Nervio vago', at: [620, 760], to: [560, 700] },
    ],
    keys: [{ kind: 'abbr', text: 'VCS', name: 'Vena cava superior', at: [300, 600] }],
  },
  {
    id: 'esquemas:p-5',
    title: 'Diafragma, vista superior',
    page: 5,
    shapes: `<ellipse cx="500" cy="640" rx="360" ry="260" fill="#f6ddd0" stroke="#8e4b32" stroke-width="4"/>
      <ellipse cx="500" cy="640" rx="120" ry="80" fill="#fbeee6" stroke="#8e4b32" stroke-width="3"/>`,
    labels: [
      { text: 'Ramo del nervio frénico', at: [560, 380], to: [520, 560] },
      { text: 'Centro tendinoso', at: [60, 1000], to: [470, 650] },
    ],
  },
];

async function drawn(d: Drawing) {
  const { marks, terms, svg } = marksOf(d);
  const page = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="${FONT}" fill="#222">
    <rect width="100%" height="100%" fill="#ffffff"/>${d.shapes}${svg}</svg>`;
  const full = await sharp(Buffer.from(page)).webp({ quality: 80 }).toBuffer();
  const thumb = await sharp(full).resize({ width: 480 }).webp({ quality: 75 }).toBuffer();
  const image = (data: Buffer): ProcessedImage => ({
    key: `plates/${hash(data.toString('base64')).slice(0, 32)}.webp`,
    width: W,
    height: H,
    contentType: 'image/webp',
    read: () => Promise.resolve(data),
  });
  const [fullImage, thumbImage] = [image(full), image(thumb)];
  const [bookId, slug] = d.id.split(':') as [string, string];
  const record = {
    id: d.id,
    bookId,
    slug,
    plateCode: d.code ?? null,
    printedPage: d.code ? null : d.page,
    pdfPage: d.page + 10,
    title: d.title,
    section: null,
    imageKey: fullImage.key,
    thumbKey: thumbImage.key,
    width: W,
    height: H,
    marks,
    terms,
  };
  return { plate: { ...record, hash: hash(record) }, images: [fullImage, thumbImage] };
}

const book = (id: string, title: string, shortTitle: string, position: number) => {
  const record = {
    id,
    title,
    shortTitle,
    edition: null,
    language: 'es',
    subject: 'anatomia',
    position,
  };
  return { ...record, hash: hash(record) };
};

const vocabulary = {
  id: 'atlas-de-prueba',
  abbreviations: { n: 'nervio', a: 'arteria', m: 'musculo', v: 'vena' },
  synonyms: [
    ['redondo', 'teres'],
    ['mayor', 'major'],
    ['dorsal ancho', 'latissimus dorsi'],
  ] as [string, string][],
  optional: ['musculo', 'musculos'],
  exclusive: [['musculo', 'musculos']],
  qualifiers: ['cortado'],
  acronyms: { vc: ['vena cava', 'vertebra cervical'] },
  known: [],
  functionWords: ['de', 'del', 'la', 'el', 'y'],
  distinctive: ['arteria', 'vena', 'nervio', 'musculo'],
  related: {},
};

const made = await Promise.all(DRAWINGS.map(drawn));
const bundle: PlatesBundle = {
  books: [
    book('atlas', 'Atlas de prueba', 'Atlas de prueba', 0),
    book('esquemas', 'Esquemas de prueba', 'Esquemas', 1),
  ],
  vocabulary: { ...vocabulary, hash: hash(vocabulary) },
  plates: made.map((m) => m.plate),
};
const media = new Map(made.flatMap((m) => m.images.map((i) => [i.key, i] as const)));
await new FolderPlates(CONTENT).save(bundle, media);
console.log(`${String(bundle.plates.length)} láminas de prueba en ${CONTENT}`);
