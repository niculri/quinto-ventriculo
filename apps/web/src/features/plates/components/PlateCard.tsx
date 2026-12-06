// A plate found: its thumbnail with the highlight, the book and the reference, the title and the first labels found, with
// the words searched in bold. The whole card opens the viewer.
import { useQueryClient } from '@tanstack/react-query';
import type { PlateResult } from '@qv/schema/plates';
import { useSignedImage } from '../../../shared/hooks/useSignedImage';
import { renewFromCache } from '../../../shared/lib/mediaRenewal';
import { foundLabels, litMarks } from '../model/plateMarks';
import { Highlighted } from './Highlighted';
import { PlateOverlay } from './PlateOverlay';
import { plateCardStrings as s } from './strings/PlateCard.strings';

const SHOWN_LABELS = 3;

export function plateRef(p: Pick<PlateResult, 'plateCode' | 'printedPage'>): string {
  if (p.plateCode) return s.plate(p.plateCode);
  return p.printedPage === null ? '' : s.page(p.printedPage);
}

export function PlateCard({
  plate,
  book,
  query,
  highlight,
  names,
  onOpen,
}: {
  plate: PlateResult;
  book: string;
  query: string;
  highlight: boolean;
  names: boolean;
  onOpen: (button: HTMLButtonElement) => void;
}) {
  const image = useSignedImage(plate.thumb.src, renewFromCache(useQueryClient()));
  const labels = foundLabels(plate);
  const title = plate.title ?? s.untitled;
  return (
    <button
      type="button"
      onClick={(e) => onOpen(e.currentTarget)}
      aria-label={s.open(title)}
      data-plate={plate.id}
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface text-left transition-colors hover:border-brand focus-visible:border-brand focus-visible:outline-none"
    >
      <span className="block bg-white p-1.5">
        <span
          className="relative block w-full"
          style={{ aspectRatio: `${String(plate.width)} / ${String(plate.height)}` }}
        >
          {image.src && !image.failure ? (
            <img
              key={image.attempt}
              src={image.src}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={image.onError}
              onLoad={image.onLoad}
              className="absolute inset-0 size-full"
            />
          ) : null}
          {highlight ? (
            <PlateOverlay
              marks={litMarks(plate)}
              width={plate.width}
              height={plate.height}
              names={names}
            />
          ) : null}
        </span>
      </span>
      <span className="block px-3 pt-2.5 pb-3">
        <span className="block text-xs text-muted">{s.source(book, plateRef(plate))}</span>
        <span className="mt-0.5 mb-1 block text-sm font-semibold">{plate.title}</span>
        {labels.length ? (
          <span className="block text-[0.84rem] text-muted">
            {labels.slice(0, SHOWN_LABELS).map((label, i) => (
              <span key={label}>
                {i ? ' · ' : ''}
                <Highlighted text={label} query={query} />
              </span>
            ))}
            {labels.length > SHOWN_LABELS ? ` · ${s.more(labels.length - SHOWN_LABELS)}` : ''}
          </span>
        ) : null}
      </span>
    </button>
  );
}
