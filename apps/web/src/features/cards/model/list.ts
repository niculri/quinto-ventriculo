// The cards page's virtual list without React: its heights, its items in order, and which one is at a height.

import type { Lecture } from './groups';
import type { Matched } from './filters';

/** The site's bar over the list: the lecture and topic on top stay under it. */
export const BAR = 64;

export interface ListMetrics {
  /** A box's inner margin, the same on the left and over the lecture's title (shared/ui/styles.ts `boxPad`). */
  pad: number;
  lecture: number;
  topic: number;
  row: number;
  columns: number;
  cell: number;
}

export function listMetrics(width: number, wide: boolean): ListMetrics {
  const pad = width < 560 ? 16 : 20;
  const inner = Math.max(1, width - 2 * pad);
  const columns = Math.max(2, Math.floor(inner / (wide ? 168 : 150)));
  const cellWidth = inner / columns;
  return {
    pad,
    // The title's line (28 px) under the box's margin, and a little less under it, over the line.
    lecture: pad + 28 + 14,
    topic: 36,
    row: wide ? 76 : 100,
    columns,
    cell: Math.round(cellWidth * 0.75) + 36,
  };
}

/** Room between two lectures' boxes, and under the last item of each. */
const LECTURE_GAP = 16;
export const LECTURE_END = 8;

export type ListItem = (
  | {
      kind: 'lecture';
      key: string;
      lectureId: string;
      notes: number;
      open: boolean;
      top: number;
      height: number;
    }
  | {
      kind: 'topic';
      key: string;
      lectureId: string;
      title: string;
      notes: number;
      top: number;
      height: number;
    }
  | { kind: 'row'; key: string; item: Matched; position: number; top: number; height: number }
  | { kind: 'cells'; key: string; items: Matched[]; position: number; top: number; height: number }
) & { /** The last item of its lecture's box. */ last?: boolean };

interface Cursor {
  items: ListItem[];
  top: number;
  position: number;
}

const push = (c: Cursor, item: ListItem) => {
  c.items.push(item);
  c.top += item.height;
};

function pushGroup(c: Cursor, lectureId: string, g: Lecture['groups'][number], m: ListMetrics) {
  if (g.title !== null) {
    push(c, {
      kind: 'topic',
      key: `t:${g.key}`,
      lectureId,
      title: g.title,
      notes: g.items.length,
      top: c.top,
      height: m.topic,
    });
  }
  if (g.grid) {
    for (let i = 0; i < g.items.length; i += m.columns) {
      const chunk = g.items.slice(i, i + m.columns);
      push(c, {
        kind: 'cells',
        key: `c:${g.key}:${i}`,
        items: chunk,
        position: c.position,
        top: c.top,
        height: m.cell,
      });
      c.position += chunk.length;
    }
    return;
  }
  for (const item of g.items) {
    push(c, {
      kind: 'row',
      key: `r:${item.note.note.guid}`,
      item,
      position: c.position,
      top: c.top,
      height: m.row,
    });
    c.position++;
  }
}

/**
 * Every height is known before anything is drawn, so nothing moves when rows come into view. Each lecture is a box of
 * its own; a folded one is only its heading.
 */
export function listItems(
  lectures: readonly Lecture[],
  m: ListMetrics,
  folded: ReadonlySet<string> = new Set(),
) {
  const c: Cursor = { items: [], top: 0, position: 0 };
  lectures.forEach((l, i) => {
    if (i > 0) c.top += LECTURE_GAP;
    const open = !folded.has(l.id);
    push(c, {
      kind: 'lecture',
      key: `l:${l.id}`,
      lectureId: l.id,
      notes: l.notes,
      open,
      top: c.top,
      height: m.lecture,
    });
    if (open) for (const g of l.groups) pushGroup(c, l.id, g, m);
    const end = c.items.at(-1)!;
    end.last = true;
    end.height += LECTURE_END;
    c.top += LECTURE_END;
  });
  return { items: c.items, total: c.top };
}

export function itemAt(items: readonly ListItem[], y: number): number {
  let lo = 0;
  let hi = items.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const it = items[mid]!;
    if (it.top + it.height <= y) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo);
}

export function headingAt(
  items: readonly ListItem[],
  y: number,
): { lectureId: string; topic: string | null; top: number; below: number } | null {
  if (!items.length) return null;
  let lectureId: string | null = null;
  let topic: string | null = null;
  let top = 0;
  let below = 0;
  for (let i = itemAt(items, y); i >= 0; i--) {
    const it = items[i]!;
    if (it.kind === 'topic' && topic === null) topic = it.title;
    if (it.kind === 'lecture') {
      lectureId = it.lectureId;
      top = it.top;
      below = it.top + it.height;
      break;
    }
  }
  return lectureId === null ? null : { lectureId, topic, top, below };
}
