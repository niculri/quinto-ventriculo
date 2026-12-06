// The words of a search in bold inside a label: each word of two letters or more, from the start of a word of the label,
// without accents or case; neighbors with only spaces between them make one bold piece.

export interface TextPart {
  text: string;
  bold: boolean;
  /** Where it starts in the label: a key for it. */
  at: number;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Removing the accents keeps the length of a precomposed text, so a span of `plain(text)` is one of `text`. */
function spans(text: string, query: string): [number, number][] {
  const flat = plain(text);
  const found: [number, number][] = [];
  for (const word of plain(query).split(/\s+/)) {
    if (word.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}[\\p{L}\\p{N}]*`, 'gu');
    for (const m of flat.matchAll(re)) found.push([m.index, m.index + m[0].length]);
  }
  found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: [number, number][] = [];
  for (const span of found) {
    const last = merged.at(-1);
    if (last && (span[0] <= last[1] || /^\s*$/.test(text.slice(last[1], span[0]))))
      last[1] = Math.max(last[1], span[1]);
    else merged.push([...span]);
  }
  return merged;
}

export function highlightParts(text: string, query: string): TextPart[] {
  const source = text.normalize('NFC');
  const parts: TextPart[] = [];
  let at = 0;
  for (const [from, to] of spans(source, query)) {
    if (from > at) parts.push({ text: source.slice(at, from), bold: false, at });
    parts.push({ text: source.slice(from, to), bold: true, at: from });
    at = to;
  }
  if (at < source.length) parts.push({ text: source.slice(at), bold: false, at });
  return parts;
}
