// The cards page's virtual list: a fixed-height row per note under its lecture and topic, drawn only in view, so
// nothing moves while scrolling or filtering. Each lecture is a box that folds; its title and topic stay under the bar.

import { ChevronDown } from 'lucide-react';
import type { CSSProperties, RefObject } from 'react';
import type { Lecture } from '../model/groups';
import type { Matched } from '../model/filters';
import { headingAt, itemAt, listItems, listMetrics } from '../model/list';
import type { ListItem, ListMetrics } from '../model/list';
import { BAR, LECTURE_END } from '../model/list';
import { useListKeys } from '../hooks/useListKeys';
import { useListViewport } from '../hooks/useListViewport';
import { useReveal } from '../hooks/useReveal';
import { pageScrollTop, scrollPageTo } from '../../../shared/lib/pageScroll';
import { NoteRow } from './NoteRow';
import { PhotoCell } from './PhotoCell';
import { cardListStrings } from './strings/CardList.strings';

const OVERSCAN = 600;

/** A box's margin as a CSS variable, for the `px-(--pad)` and `pt-(--pad)` of what is inside. */
const padStyle = (pad: number) => ({ '--pad': `${pad}px` }) as CSSProperties;

export interface ListProps {
  lectures: Lecture[];
  lectureTitle: (lectureId: string) => string;
  hideAnswers: boolean;
  thumbs: string | null;
  onOpen: (item: Matched) => void;
  reveal: string | null;
  folded: ReadonlySet<string>;
  onFold: (lectureId: string) => void;
}

export function CardList({ lectures, folded, ...rest }: ListProps) {
  const { boxRef, wide, width, view } = useListViewport();
  const metrics = listMetrics(width || 1, wide);
  const { items, total } = listItems(lectures, metrics, folded);
  return (
    <Rows
      {...rest}
      items={items}
      total={total}
      metrics={metrics}
      boxRef={boxRef}
      wide={wide}
      width={width}
      view={view}
    />
  );
}

// Apart from `CardList`: what the hooks below take comes in as props, so the compiler keeps the layout that
// `CardList` builds from the lectures and the width, and a scroll does not lay the list out again.
function Rows({
  items,
  total,
  metrics,
  boxRef,
  wide,
  width,
  view,
  lectureTitle,
  hideAnswers,
  thumbs,
  onOpen,
  reveal,
  onFold,
}: Omit<ListProps, 'lectures' | 'folded'> & {
  items: ListItem[];
  total: number;
  metrics: ListMetrics;
  boxRef: RefObject<HTMLElement | null>;
  wide: boolean;
  width: number;
  view: { top: number; height: number };
}) {
  useReveal({ reveal, items, width, boxRef, lectureHeight: metrics.lecture });
  const onKeyDown = useListKeys({ items, metrics, boxRef, view });

  const first = itemAt(items, view.top - OVERSCAN);
  const last = itemAt(items, view.top + view.height + OVERSCAN);
  const heading = headingAt(items, view.top + BAR + 1);
  // Only once the lecture's own title has gone under the bar: never two titles at once.
  const pinned = heading !== null && view.top + BAR >= heading.below;
  const jump = (top: number) => {
    const boxTop = boxRef.current!.getBoundingClientRect().top;
    scrollPageTo({ top: boxTop + pageScrollTop() + top - BAR });
  };
  // Folding a lecture already scrolled into brings its title back under the bar.
  const fold = (lectureId: string, top: number) => {
    onFold(lectureId);
    if (top < view.top + BAR) jump(top);
  };

  return (
    <section
      ref={boxRef}
      aria-label={cardListStrings.list.label}
      onKeyDown={onKeyDown}
      className="relative mt-2"
      style={{ height: total }}
    >
      {pinned ? (
        <PinnedTitle
          title={lectureTitle(heading.lectureId)}
          topic={heading.topic}
          metrics={metrics}
          onJump={() => {
            jump(heading.top);
          }}
          onFold={() => {
            fold(heading.lectureId, heading.top);
          }}
        />
      ) : null}
      {width
        ? items.slice(first, last + 1).map((it) => (
            <div
              key={it.key}
              className={`absolute inset-x-0 overflow-hidden border-x border-border bg-surface ${it.kind === 'lecture' ? 'rounded-t-xl border-t' : ''} ${it.last ? 'rounded-b-xl border-b [&>button]:border-b-0' : ''}`}
              style={{
                top: it.top,
                height: it.height,
                ...padStyle(metrics.pad),
                paddingBottom: it.last ? LECTURE_END : 0,
              }}
            >
              <Item
                it={it}
                lectureTitle={lectureTitle}
                hideAnswers={hideAnswers}
                thumbs={thumbs}
                onOpen={onOpen}
                wide={wide}
                columns={metrics.columns}
                cell={metrics.cell}
                onFold={fold}
              />
            </div>
          ))
        : null}
    </section>
  );
}

/** The lecture's title row, in its box and pinned under the bar: the same margins, so nothing jumps between them. */
const LECTURE_ROW =
  'flex h-full w-full items-start gap-2 px-(--pad) pt-(--pad) text-left outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset';

function PinnedTitle({
  title,
  topic,
  metrics,
  onJump,
  onFold,
}: {
  title: string;
  topic: string | null;
  metrics: ListMetrics;
  onJump: () => void;
  onFold: () => void;
}) {
  return (
    <div className="sticky z-10 h-0" style={{ top: BAR }}>
      <div
        className="flex items-center gap-2 rounded-b-lg border-x border-b border-border bg-surface/95 px-(--pad) backdrop-blur"
        style={{ height: 48, ...padStyle(metrics.pad) }}
      >
        <button
          type="button"
          onClick={onFold}
          aria-label={cardListStrings.pinned.fold(title)}
          className="-m-1 flex-none rounded p-1 text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onJump}
          aria-label={cardListStrings.pinned.jump(title)}
          className="flex min-w-0 flex-1 items-baseline gap-2 text-left hover:text-brand"
        >
          <span className="min-w-0 truncate font-serif font-semibold">{title}</span>
          {topic ? <span className="min-w-0 truncate text-sm text-muted">› {topic}</span> : null}
        </button>
      </div>
    </div>
  );
}

function Item({
  it,
  lectureTitle,
  hideAnswers,
  thumbs,
  onOpen,
  wide,
  columns,
  cell,
  onFold,
}: {
  it: ListItem;
  lectureTitle: (id: string) => string;
  hideAnswers: boolean;
  thumbs: string | null;
  onOpen: (m: Matched) => void;
  wide: boolean;
  columns: number;
  cell: number;
  onFold: (lectureId: string, top: number) => void;
}) {
  switch (it.kind) {
    case 'lecture':
      return <LectureRow it={it} title={lectureTitle(it.lectureId)} onFold={onFold} />;
    case 'topic':
      return (
        <h3
          aria-label={cardListStrings.heading(it.title, it.notes)}
          className="flex h-full items-center justify-between gap-3 border-b border-border px-(--pad) text-sm"
        >
          <span className="min-w-0 truncate font-medium text-muted">{it.title}</span>
          <span className="flex-none text-xs text-muted tabular-nums">{it.notes}</span>
        </h3>
      );
    case 'row':
      return (
        <NoteRow
          m={it.item}
          position={it.position}
          hideAnswers={hideAnswers}
          thumbs={thumbs}
          onOpen={onOpen}
          wide={wide}
        />
      );
    case 'cells':
      return (
        <div
          className="grid h-full px-(--pad)"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {it.items.map((m, i) => (
            <div key={m.note.note.guid} className="h-full min-w-0">
              <PhotoCell
                m={m}
                position={it.position + i}
                hideAnswers={hideAnswers}
                thumbs={thumbs}
                onOpen={onOpen}
                imageHeight={cell - 44}
              />
            </div>
          ))}
        </div>
      );
  }
}

function LectureRow({
  it,
  title,
  onFold,
}: {
  it: Extract<ListItem, { kind: 'lecture' }>;
  title: string;
  onFold: (lectureId: string, top: number) => void;
}) {
  return (
    <h2
      aria-label={cardListStrings.heading(title, it.notes)}
      className={`h-full ${it.open ? 'border-b border-border' : ''}`}
    >
      <button
        type="button"
        onClick={() => {
          onFold(it.lectureId, it.top);
        }}
        aria-expanded={it.open}
        className={LECTURE_ROW}
      >
        <ChevronDown
          className={`mt-1.5 size-4 flex-none text-muted transition-transform ${it.open ? '' : '-rotate-90'}`}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{title}</span>
        <span className="mt-1 flex-none text-sm text-muted tabular-nums">
          {cardListStrings.notes(it.notes)}
        </span>
      </button>
    </h2>
  );
}
