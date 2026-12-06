// The viewer's side: close, the book and the title, «1 de N» between ← and →, the switches, the marks found (the current
// one in orange) and how to use the keys.
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { button } from '../../../shared/ui/styles';
import type { PlateViewState } from '../hooks/usePlateView';
import type { LitMark } from '../model/plateMarks';
import { Highlighted } from './Highlighted';
import { ViewSwitches } from './ViewSwitches';
import { plateViewerStrings as s } from './strings/PlateViewer.strings';

const small = `${button.base} border border-border bg-surface px-3 py-1.5 text-ink hover:bg-surface-2`;

export function ViewerPanel({
  source,
  title,
  marks,
  current,
  query,
  view,
  onGo,
}: {
  source: string;
  title: string;
  marks: readonly LitMark[];
  current: number;
  query: string;
  view: PlateViewState;
  onGo: (index: number) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <aside className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto border-border p-4 md:border-l md:p-[18px]">
      <div>
        <Dialog.Close className={small}>
          <X className="size-4" aria-hidden="true" /> {s.close}
        </Dialog.Close>
      </div>
      <div>
        <p className="text-xs text-muted">{source}</p>
        <Dialog.Title className="mt-0.5 text-[1.05rem] font-semibold">{title}</Dialog.Title>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={small}
          aria-label={s.previous}
          onClick={() => onGo(current - 1)}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <span
          className="min-w-16 text-center text-[0.8rem] text-muted tabular-nums"
          aria-live="polite"
        >
          {marks.length ? s.position(current + 1, marks.length) : s.none}
        </span>
        <button
          type="button"
          className={small}
          aria-label={s.next}
          onClick={() => onGo(current + 1)}
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <ViewSwitches state={view} column />
      <ol ref={listRef} aria-label={s.labels} className="grid gap-1.5 text-[0.88rem]">
        {marks.map((m, i) => (
          <li key={m.id}>
            <button
              type="button"
              aria-current={i === current}
              onClick={() => onGo(i)}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-left ${
                i === current
                  ? 'border-[#ea580c] bg-[#ea580c] text-white [&_b]:bg-transparent [&_b]:text-white'
                  : 'border-border hover:bg-surface-2'
              }`}
            >
              <Highlighted text={m.text} query={query} />
            </button>
          </li>
        ))}
      </ol>
      <p className="text-[0.78rem] text-muted pointer-coarse:hidden">{s.help}</p>
    </aside>
  );
}
