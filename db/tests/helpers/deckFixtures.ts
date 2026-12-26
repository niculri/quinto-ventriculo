// The decks of the tests of «Publicaciones»: notes with holes, as the importer uploads them.
import { BC, decksOf, leafOf, noteType } from './importFixtures';

const LEAF = leafOf(BC);

/** A cloze note: what each of its numbers asks; `thumb` makes it an occlusion for the browser. */
export const noteOf = (
  guid: string,
  asks: Record<number, string>,
  { code = `T-${guid}`, deckId = LEAF, front = `Texto de ${guid}`, place = 1 } = {},
) => ({
  guid,
  noteTypeId: noteType.id,
  fields: {
    Texto: Object.entries(asks)
      .map(([ord, what]) => `{{c${String(Number(ord) + 1)}::${what}}}`)
      .join(' y '),
  },
  tags: ['profe'],
  code,
  version: 1,
  createdAt: null,
  index: {
    fields: ['x'],
    sortField: guid,
    kind: 'cloze',
    topic: 'Tema',
    front,
    back: '',
    thumb: null,
    labels: 0,
    origin: ['profe'],
  },
  cards: Object.entries(asks).map(([ord, what]) => ({
    ord: Number(ord),
    deckId,
    frontHtml: `<p>${what}<img data-media="cards/${guid}.webp"></p>`,
    backHtml: `<p>${what}</p>`,
    sortField: guid,
    priority: 1,
    position: place,
    region: null,
    source: null,
  })),
});
export type DeckNote = ReturnType<typeof noteOf>;

export const deckOf = (notes: DeckNote[], id = LEAF) => {
  const decks = decksOf(BC);
  const own = { ...decks.at(-1)!, id, name: id === LEAF ? decks.at(-1)!.name : 'Otro' };
  return {
    id,
    title: 'Tema',
    courseId: 'biologia-celular',
    assessmentId: BC,
    position: 1,
    gymkana: null,
    decks: [...decks.slice(0, -1), own],
    notes,
  };
};
