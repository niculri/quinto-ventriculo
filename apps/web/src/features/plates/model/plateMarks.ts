// The marks a search lights up on a plate, in the order of its hits, each with what the viewer's list says and the name
// written on the image (a number's or an abbreviation's, or a label the page does not draw); and the labels of a card.
import type { PlateHit, PlateMark, PlateResult } from '@qv/schema/plates';

export interface LitMark {
  id: number;
  kind: PlateMark['kind'];
  box: PlateMark['box'];
  /** What the list of the viewer says. */
  text: string;
  /** The name written beside a number or an abbreviation, or over a label that is not drawn; null for the others. */
  name: string | null;
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const keyed = (kind: PlateMark['kind']) => kind === 'number' || kind === 'abbr';

const inLatin = (h: PlateHit) => h.lang === 'la';

/**
 * The terms found that are not the title, named as they are written: those not in Latin (Feneis gives the Latin too),
 * or all when every one is.
 */
function named(hits: PlateHit[]): PlateHit[] {
  const found = hits.filter((h) => h.place !== 'title');
  const spanish = found.filter((h) => !inLatin(h));
  return spanish.length ? spanish : found;
}

export function litMarks(result: Pick<PlateResult, 'marks' | 'hits'>): LitMark[] {
  const byId = new Map(result.marks.map((m) => [m.id, m]));
  const order = [...new Set([...result.hits.flatMap((h) => h.marks), ...byId.keys()])];
  return order.flatMap((id) => {
    const mark = byId.get(id);
    if (!mark) return [];
    const hit = named(result.hits.filter((h) => h.marks.includes(id)))[0];
    const name = hit ? capitalized(hit.text) : '';
    if (keyed(mark.kind)) {
      return [
        { ...pick(mark), text: name ? `${mark.text} · ${name}` : mark.text, name: name || null },
      ];
    }
    return [{ ...pick(mark), text: mark.text, name: mark.drawn === false ? mark.text : null }];
  });
}

const pick = (m: PlateMark) => ({ id: m.id, kind: m.kind, box: m.box });

/** The labels a card lists: the terms found, once each, without the title and, if some is not, without the Latin. */
export function foundLabels(result: Pick<PlateResult, 'hits'>): string[] {
  return [...new Set(named(result.hits).map((h) => h.text))];
}
