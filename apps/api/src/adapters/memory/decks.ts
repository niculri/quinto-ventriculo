// The Anki decks of an importer bundle, answered like the content database's SQL functions.
import type {
  AnkiCatalog,
  AnkiNoteTypeRecord,
  CardDetail,
  CardKind,
  CardSummary,
  ContentBundle,
  DeckDetail,
} from '@qv/schema';

type BundleCard = {
  note: ContentBundle['ankiNotes'][number];
  card: ContentBundle['ankiNotes'][number]['cards'][number];
  type: AnkiNoteTypeRecord | undefined;
};

interface DeckIndex {
  decks: Map<string, ContentBundle['ankiDecks'][number]>;
  children: Map<string, string[]>;
  cards: BundleCard[];
}

function indexOf(bundle: ContentBundle): DeckIndex {
  const children = new Map<string, string[]>();
  for (const d of bundle.ankiDecks) {
    if (d.parentId) children.set(d.parentId, [...(children.get(d.parentId) ?? []), d.id]);
  }
  const noteTypes = new Map(bundle.ankiNoteTypes.map((t) => [t.id, t]));
  return {
    decks: new Map(bundle.ankiDecks.map((d) => [d.id, d])),
    children,
    cards: bundle.ankiNotes.flatMap((note) =>
      note.cards.map((card) => ({ note, card, type: noteTypes.get(note.noteTypeId) })),
    ),
  };
}

const subtree = (index: DeckIndex, id: string): { id: string; depth: number }[] => {
  const out = [{ id, depth: 0 }];
  for (const node of out) {
    for (const c of index.children.get(node.id) ?? []) out.push({ id: c, depth: node.depth + 1 });
  }
  return out;
};

type BundleNote = BundleCard['note'];

const priorityOf = (c: { priority?: number | null | undefined }) => c.priority ?? 1;

const stats = (index: DeckIndex, id: string) => {
  const ids = new Set(subtree(index, id).map((x) => x.id));
  const inside = index.cards.filter((c) => ids.has(c.card.deckId));
  const of = (p: number) => inside.filter((c) => priorityOf(c.card) === p).length;
  return {
    noteCount: new Set(inside.map((c) => c.note.guid)).size,
    cardCount: inside.length,
    priorityCards: [of(1), of(2), of(3)] as [number, number, number],
  };
};

/** The note's priorities as a mask: bit 1 for p1, 2 for p2, 4 for p3. */
const maskOf = (n: BundleNote) => n.cards.reduce((m, c) => m | (1 << (priorityOf(c) - 1)), 0);

const byMask = (notes: BundleNote[]) =>
  [1, 2, 3, 4, 5, 6, 7].map((m) => notes.filter((n) => maskOf(n) === m).length);

const ownNotes = (index: DeckIndex, id: string) => {
  const notes = new Set(index.cards.filter((c) => c.card.deckId === id).map((c) => c.note));
  const below = new Set(subtree(index, id).map((x) => x.id));
  return {
    notes,
    exclusive: [...notes].filter((n) => n.cards.every((c) => c.deckId === id)),
    closed: [...notes].filter((n) => n.cards.every((c) => below.has(c.deckId))),
  };
};

const own = (index: DeckIndex, id: string) => {
  const { notes, exclusive, closed } = ownNotes(index, id);
  return {
    ownNoteCount: notes.size,
    exclusiveNoteCount: exclusive.length,
    closedNoteCount: closed.length,
    exclusiveNotesByMask: byMask(exclusive),
    closedNotesByMask: byMask(closed),
  };
};

type Facet = { region: string | null; source: string | null };

const facetOfCard = (c: {
  region?: string | null | undefined;
  source?: string | null | undefined;
}): Facet => ({
  region: c.region ?? null,
  source: c.source ?? null,
});

/** A note's region and source are the greatest of its cards', as max() in the SQL. */
const facetOfNote = (n: BundleNote): Facet => {
  const top = (xs: (string | null)[]) =>
    xs.reduce<string | null>((m, x) => (x !== null && (m === null || x > m) ? x : m), null);
  const all = n.cards.map(facetOfCard);
  return { region: top(all.map((f) => f.region)), source: top(all.map((f) => f.source)) };
};

const keyOf = (f: Facet) => JSON.stringify([f.region, f.source]);
const faceted = (f: Facet) => f.region !== null || f.source !== null;

// A region or a source is never empty, so '' puts none first, as `nulls first` does.
const sortKey = (f: Facet) => [f.region ?? '', f.source ?? ''] as const;
const bySortKey = (a: Facet, b: Facet) => {
  const [x, y] = [sortKey(a), sortKey(b)];
  return compare(x[0], y[0]) || compare(x[1], y[1]);
};

/** The deck's counts by region and source, like `facets` of anki_deck_tree(); none without any. */
const facets = (index: DeckIndex, id: string) => {
  const ids = new Set(subtree(index, id).map((x) => x.id));
  const cards = index.cards.filter((c) => ids.has(c.card.deckId) && faceted(facetOfCard(c.card)));
  const { exclusive, closed } = ownNotes(index, id);
  const keys = new Map<string, Facet>();
  for (const f of [
    ...cards.map((c) => facetOfCard(c.card)),
    ...[...exclusive, ...closed].map(facetOfNote).filter(faceted),
  ]) {
    keys.set(keyOf(f), f);
  }
  if (!keys.size) return {};
  const same = (f: Facet) => (n: BundleNote) => keyOf(facetOfNote(n)) === keyOf(f);
  const list = [...keys.values()].sort(bySortKey).map((f) => {
    const mine = cards.filter((c) => keyOf(facetOfCard(c.card)) === keyOf(f));
    const of = (p: number) => mine.filter((c) => priorityOf(c.card) === p).length;
    return {
      ...f,
      cards: [of(1), of(2), of(3)] as [number, number, number],
      exclusiveNotesByMask: byMask(exclusive.filter(same(f))),
      closedNotesByMask: byMask(closed.filter(same(f))),
    };
  });
  return { facets: list };
};

const leaf = (name: string) => name.split('::').at(-1)!;

function treeOf(bundle: ContentBundle, index: DeckIndex): AnkiCatalog {
  return {
    decks: bundle.ankiDecks.map((d) => ({
      id: d.id,
      name: d.name,
      parentId: d.parentId,
      preset: d.preset,
      semester: d.semester,
      courseId: d.courseId,
      assessmentId: d.assessmentId,
      ...stats(index, d.id),
      ...own(index, d.id),
      ...facets(index, d.id),
    })),
    presets: bundle.ankiPresets.map((p) => ({ name: p.name, config: p.config })),
    noteTypes: bundle.ankiNoteTypes.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      occlusion: t.occlusion,
      fields: t.fields,
      templates: t.templates.map((x) => x.name),
      sortField: t.sortField,
    })),
  };
}

function deckOf(bundle: ContentBundle, index: DeckIndex, id: string): DeckDetail | null {
  const d = index.decks.get(id);
  if (!d?.courseId) return null;
  const tree = subtree(index, id);
  const ids = new Set(tree.map((x) => x.id));
  const subdecks = tree
    .filter((x) => x.depth > 0)
    .map((x) => ({ ...x, deck: index.decks.get(x.id)! }))
    .sort((a, b) => a.depth - b.depth || compare(a.deck.name, b.deck.name))
    .map(({ deck }) => ({
      id: deck.id,
      name: leaf(deck.name),
      parentId: deck.parentId,
      preset: deck.preset,
      cardCount: stats(index, deck.id).cardCount,
    }));
  const list: CardSummary[] = index.cards
    .filter((c) => ids.has(c.card.deckId))
    .sort(
      (a, b) =>
        comparePositions(a.card.position ?? null, b.card.position ?? null) ||
        compareCodes(a.note.code, b.note.code) ||
        compare(a.note.guid, b.note.guid) ||
        a.card.ord - b.card.ord,
    )
    .map(({ note, card, type }) => ({
      noteGuid: note.guid,
      ord: card.ord,
      deckId: card.deckId,
      code: note.code,
      version: note.version,
      kind: kindOf(type),
      text: card.sortField,
      priority: card.priority ?? null,
      position: card.position ?? null,
      ...(faceted(facetOfCard(card)) ? facetOfCard(card) : {}),
    }));
  return {
    id: d.id,
    name: leaf(d.name),
    fullName: d.name,
    description: d.description,
    courseId: d.courseId,
    assessmentId: d.assessmentId,
    preset: d.preset,
    ...stats(index, d.id),
    subdecks,
    cards: list,
    presets: bundle.ankiPresets.map((p) => ({ name: p.name, config: p.config })),
  };
}

function cardOf(index: DeckIndex, noteGuid: string, ord: number): CardDetail | null {
  const found = index.cards.find((c) => c.note.guid === noteGuid && c.card.ord === ord);
  if (!found) return null;
  const { note, card, type } = found;
  return {
    noteGuid,
    ord,
    deckId: card.deckId,
    code: note.code,
    version: note.version,
    kind: kindOf(type),
    front: card.frontHtml,
    back: card.backHtml,
    css: type?.css ?? '',
  };
}

export function memoryDecks(bundle: ContentBundle) {
  const index = indexOf(bundle);
  return {
    courseOf: (id: string): string | null => index.decks.get(id)?.courseId ?? null,
    tree: () => treeOf(bundle, index),
    deck: (id: string) => deckOf(bundle, index, id),
    card: (noteGuid: string, ord: number) => cardOf(index, noteGuid, ord),
  };
}

function kindOf(type: Pick<AnkiNoteTypeRecord, 'kind' | 'occlusion'> | undefined): CardKind {
  if (type?.occlusion) return 'occlusion';
  return type?.kind === 'cloze' ? 'cloze' : 'basic';
}

/** Byte order, like Postgres' «C» collation. */
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const comparePositions = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;

const compareCodes = (a: string | null, b: string | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : compare(a, b);
