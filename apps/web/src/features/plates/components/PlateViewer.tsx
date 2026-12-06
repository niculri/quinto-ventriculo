// The viewer of a plate: the whole plate with the marks found, the current one in orange, and beside it (below, on a
// phone) «1 de N», the switches and the list. ← → go from mark to mark, D and N turn the switches, a click zooms in.
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { PlateResult } from '@qv/schema/plates';
import { useApi } from '../../../shared/hooks/useApi';
import { useSignedImage } from '../../../shared/hooks/useSignedImage';
import { renewFromCache } from '../../../shared/lib/mediaRenewal';
import type { Point } from '../../../shared/lib/zoom';
import { ImageViewer } from '../../../shared/ui/ImageViewer';
import { plateQuery } from '../api/queries';
import type { PlateViewState } from '../hooks/usePlateView';
import { litMarks } from '../model/plateMarks';
import { PlateOverlay } from './PlateOverlay';
import { ViewerPanel } from './ViewerPanel';
import { ViewerStage } from './ViewerStage';
import { viewSwitchesStrings } from './strings/ViewSwitches.strings';

export interface OpenPlate {
  plate: PlateResult;
  source: string;
}

export function PlateViewer({
  open,
  query,
  view,
  onClose,
}: {
  open: OpenPlate | null;
  query: string;
  view: PlateViewState;
  onClose: () => void;
}) {
  return (
    <Dialog.Root open={!!open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        {open ? <ViewerContent key={open.plate.id} open={open} query={query} view={view} /> : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ViewerContent({
  open,
  query,
  view,
}: {
  open: OpenPlate;
  query: string;
  view: PlateViewState;
}) {
  const { plate, source } = open;
  const detail = useQuery(plateQuery(useApi(), plate.id));
  const image = useSignedImage(
    detail.data?.image.src ?? plate.thumb.src,
    renewFromCache(useQueryClient()),
  );
  const marks = litMarks(plate);
  const [current, setCurrent] = useState(0);
  const [zoomAt, setZoomAt] = useState<Point | null>(null);
  // Radix gives the focus back only to a Dialog.Trigger: the card that opened it is none.
  const [opener] = useState(() => document.activeElement);
  const go = (i: number) => {
    if (marks.length) setCurrent((i + marks.length) % marks.length);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight') go(current + 1);
    else if (e.key === 'ArrowLeft') go(current - 1);
    else if (e.key === 'd' || e.key === 'D') view.toggle('highlight');
    else if (e.key === 'n' || e.key === 'N') view.toggle('names');
    else return;
    e.preventDefault();
  };
  const overlay = view.view.highlight ? (
    <PlateOverlay
      marks={marks}
      width={plate.width}
      height={plate.height}
      current={current}
      names={view.view.names}
    />
  ) : null;
  const title = plate.title ?? '';

  return (
    <Dialog.Content
      aria-describedby={undefined}
      onKeyDown={onKeyDown}
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        if (opener instanceof HTMLElement && opener.isConnected)
          opener.focus({ preventScroll: true });
      }}
      className="fixed inset-0 z-50 flex flex-col bg-bg outline-none md:grid md:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <ViewerStage plate={plate} image={image} title={title} onZoom={setZoomAt}>
        {overlay}
      </ViewerStage>
      <ViewerPanel
        source={source}
        title={title}
        marks={marks}
        current={current}
        query={query}
        view={view}
        onGo={go}
      />
      <ImageViewer
        image={
          zoomAt && image.src
            ? {
                src: image.src,
                alt: title,
                caption: title ? `${source} · ${title}` : source,
                focus: zoomAt,
                overlay,
                toggle: {
                  label: viewSwitchesStrings.highlight,
                  on: view.view.highlight,
                  onToggle: () => view.toggle('highlight'),
                },
              }
            : null
        }
        onClose={() => setZoomAt(null)}
      />
    </Dialog.Content>
  );
}
