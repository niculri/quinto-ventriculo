// The viewer's stage: the plate as big as fits, zoomed right there by pinch, drag, double tap, wheel or its buttons, with
// its highlight drawn over it, and the close button in its corner.
import * as Dialog from '@radix-ui/react-dialog';
import { Maximize2, Minimize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import type { useImageZoom } from '../../../shared/hooks/useImageZoom';
import type { Size } from '../../../shared/lib/zoom';
import { ZoomStage } from '../../../shared/ui/ZoomStage';
import { imageViewerStrings } from '../../../shared/ui/strings/ImageViewer.strings';
import { plateViewerStrings as s } from './strings/PlateViewer.strings';

const TOOL =
  'inline-flex size-10 items-center justify-center rounded-full text-ink hover:bg-surface-2 aria-disabled:pointer-events-none aria-disabled:opacity-40';

export function ViewerStage({
  src,
  title,
  zoom,
  stageRef,
  natural,
  onLoaded,
  children,
}: {
  src: string | null;
  title: string;
  zoom: ReturnType<typeof useImageZoom>;
  stageRef: RefObject<HTMLDivElement | null>;
  natural: Size | null;
  onLoaded: (size: Size) => void;
  /** The highlight. */
  children: ReactNode;
}) {
  return (
    <div className="relative flex h-[64dvh] min-h-0 flex-none flex-col bg-surface-2 md:h-auto md:flex-auto dark:bg-chrome">
      {src ? (
        <ZoomStage
          image={{ src, alt: title, overlay: children }}
          natural={natural}
          zoom={zoom}
          stageRef={stageRef}
          onLoaded={onLoaded}
        />
      ) : (
        <div className="flex-1" />
      )}
      <div className="absolute top-2 right-2 flex items-center gap-0.5 rounded-full border border-border bg-surface/95 p-1 shadow-float">
        <button
          type="button"
          className={TOOL}
          onClick={zoom.zoomOut}
          aria-disabled={zoom.fitted}
          aria-label={imageViewerStrings.zoomOut}
        >
          <ZoomOut className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={TOOL}
          onClick={zoom.zoomIn}
          aria-disabled={zoom.atMax}
          aria-label={imageViewerStrings.zoomIn}
        >
          <ZoomIn className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={TOOL}
          onClick={zoom.fitted ? zoom.toggle : zoom.toFit}
          aria-label={zoom.fitted ? s.zoom : imageViewerStrings.fit}
        >
          {zoom.fitted ? (
            <Maximize2 className="size-5" aria-hidden="true" />
          ) : (
            <Minimize2 className="size-5" aria-hidden="true" />
          )}
        </button>
        <Dialog.Close aria-label={s.close} className={`${TOOL} ml-1 bg-surface-2`}>
          <X className="size-5" aria-hidden="true" />
        </Dialog.Close>
      </div>
    </div>
  );
}
