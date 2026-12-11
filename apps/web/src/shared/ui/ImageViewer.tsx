// A full-screen viewer to read an image at its natural size, zoomed by touch, mouse or keyboard (+ − 0 and arrows).
// Opened from a note, a card or a test.

import * as Dialog from '@radix-ui/react-dialog';
import { QueryClientContext } from '@tanstack/react-query';
import { use, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  Contrast,
  Maximize2,
  MessageSquareWarning,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useImageZoom } from '../hooks/useImageZoom';
import { useViewerImage } from '../hooks/useViewerImage';
import { renewFromCache } from '../lib/mediaRenewal';
import { MediaFallback } from './MediaFallback';
import type { Point, Size } from '../lib/zoom';
import { imageViewerStrings } from './strings/ImageViewer.strings';
import { sharedStrings } from '../strings/shared.strings';

export interface OpenImage {
  src: string;
  alt: string;
  caption: string;
  /** How wide (CSS px) it was where it was opened: the viewer never opens it smaller than that. */
  shown?: number | undefined;
  /** A point to open on, in fractions of the image (an occlusion's mask), at its natural size. */
  focus?: Point | undefined;
  section?: string | undefined;
  sectionTitle?: string | undefined;
  /** Drawn over the image, in its box, zoomed with it (a plate's highlight). */
  overlay?: ReactNode;
  /** A button of the bar that turns something on and off (a plate's highlight, without a keyboard on a phone). */
  toggle?: ImageToggle | undefined;
}

interface ImageToggle {
  label: string;
  on: boolean;
  onToggle: () => void;
}

export function ImageViewer({
  image,
  onClose,
  onReport,
}: {
  image: OpenImage | null;
  onClose: () => void;
  onReport?: (image: OpenImage) => void;
}) {
  return (
    <Dialog.Root open={!!image} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90" />
        {image ? <Viewer image={image} onClose={onClose} onReport={onReport} /> : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// At a limit a button is aria-disabled, not disabled: a disabled button loses the focus, and with it the viewer's keys.
const TOOL =
  'relative inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/15 aria-disabled:pointer-events-none aria-disabled:opacity-40';

function Toolbar({
  zoom,
  closeRef,
  toggle,
}: {
  zoom: ReturnType<typeof useImageZoom>;
  closeRef: RefObject<HTMLButtonElement | null>;
  toggle: ImageToggle | undefined;
}) {
  const percent = zoom.view ? Math.round(zoom.view.scale * 100) : null;
  return (
    <div
      role="group"
      aria-label={imageViewerStrings.zoom}
      className="flex flex-none items-center justify-end gap-1 px-2 py-2"
    >
      <button
        type="button"
        className={TOOL}
        onClick={zoom.zoomOut}
        aria-disabled={zoom.fitted}
        aria-label={imageViewerStrings.zoomOut}
      >
        <ZoomOut className="size-5" aria-hidden="true" />
      </button>
      <span className="w-12 text-center text-sm tabular-nums text-white/80" aria-hidden="true">
        {percent === null ? '' : `${percent} %`}
      </span>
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
        onClick={zoom.toggle}
        aria-label={
          zoom.fitted
            ? zoom.atNatural
              ? imageViewerStrings.double
              : imageViewerStrings.natural
            : imageViewerStrings.fit
        }
      >
        {zoom.fitted ? (
          <Maximize2 className="size-5" aria-hidden="true" />
        ) : (
          <Minimize2 className="size-5" aria-hidden="true" />
        )}
      </button>
      {toggle ? (
        <button
          type="button"
          className={`${TOOL} aria-pressed:bg-white/15`}
          onClick={toggle.onToggle}
          aria-pressed={toggle.on}
          aria-label={toggle.label}
        >
          <Contrast className="size-5" aria-hidden="true" />
        </button>
      ) : null}
      <Dialog.Close
        ref={closeRef}
        aria-label={sharedStrings.close}
        className={`${TOOL} ml-2 bg-white/10`}
      >
        <X className="size-5" aria-hidden="true" />
      </Dialog.Close>
    </div>
  );
}

function Footer({
  image,
  onReport,
}: {
  image: OpenImage;
  onReport: ((image: OpenImage) => void) | undefined;
}) {
  return image.caption || onReport ? (
    <div className="flex flex-none flex-col items-center gap-2 px-4 pt-2 pb-3">
      {image.caption ? (
        <p
          id="image-viewer-caption"
          className="max-h-24 max-w-3xl touch-pan-y overflow-y-auto text-center text-sm leading-relaxed text-white/85"
        >
          {image.caption}
        </p>
      ) : null}
      {onReport ? (
        <button
          type="button"
          onClick={() => onReport(image)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-sm text-white hover:bg-white/20"
        >
          <MessageSquareWarning className="size-4" aria-hidden="true" /> {imageViewerStrings.report}
        </button>
      ) : null}
    </div>
  ) : null;
}

function Stage({
  image,
  natural,
  zoom,
  stageRef,
  onLoaded,
}: {
  image: OpenImage;
  natural: Size | null;
  zoom: ReturnType<typeof useImageZoom>;
  stageRef: RefObject<HTMLDivElement | null>;
  onLoaded: (size: Size) => void;
}) {
  // Without a query client (a piece drawn alone) a failed image is only tried again as it is.
  const client = use(QueryClientContext);
  const picture = useViewerImage(image.src, client ? renewFromCache(client) : null);
  const placed =
    zoom.view && natural
      ? {
          width: natural.width,
          height: natural.height,
          transform: `translate(${zoom.view.x}px, ${zoom.view.y}px) scale(${zoom.view.scale})`,
        }
      : null;

  return (
    <div
      ref={stageRef}
      data-testid="image-stage"
      className={`relative min-h-0 flex-1 touch-none overflow-hidden select-none ${
        zoom.fitted ? 'cursor-zoom-in' : 'cursor-grab active:cursor-grabbing'
      }`}
      {...zoom.handlers}
    >
      <img
        key={picture.attempt}
        src={picture.src}
        alt={image.alt}
        draggable={false}
        onError={picture.onError}
        onLoad={(e) => {
          picture.onLoad();
          onLoaded({
            width: e.currentTarget.naturalWidth || 1,
            height: e.currentTarget.naturalHeight || 1,
          });
        }}
        style={placed && picture.state === 'shown' ? placed : { visibility: 'hidden' }}
        className="absolute top-0 left-0 max-w-none origin-top-left bg-white"
      />
      {image.overlay && placed ? (
        <div
          aria-hidden="true"
          style={placed}
          className="pointer-events-none absolute top-0 left-0 origin-top-left"
        >
          {image.overlay}
        </div>
      ) : null}
      {picture.state === 'shown' ? null : (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <MediaFallback
            alt={image.alt}
            retrying={picture.state === 'retrying'}
            onRetry={picture.retry}
          />
        </div>
      )}
    </div>
  );
}

function Viewer({
  image,
  onClose,
  onReport,
}: {
  image: OpenImage;
  onClose: () => void;
  onReport: ((image: OpenImage) => void) | undefined;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Radix gives the focus back only to a Dialog.Trigger: the figure, the card or the photo that opened it is none.
  const [opener] = useState(() => document.activeElement);
  const [natural, setNatural] = useState<Size | null>(null);
  const zoom = useImageZoom(stageRef, natural, onClose, image.shown, image.focus);

  return (
    <Dialog.Content
      aria-describedby={image.caption ? 'image-viewer-caption' : undefined}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        closeRef.current?.focus();
      }}
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        if (opener instanceof HTMLElement && opener.isConnected)
          opener.focus({ preventScroll: true });
      }}
      onKeyDown={zoom.onKeyDown}
      className="fixed inset-0 z-50 flex touch-none flex-col bg-black pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-white outline-none"
    >
      <Dialog.Title className="sr-only">{image.alt || imageViewerStrings.title}</Dialog.Title>
      <Toolbar zoom={zoom} closeRef={closeRef} toggle={image.toggle} />
      <Stage
        image={image}
        natural={natural}
        zoom={zoom}
        stageRef={stageRef}
        onLoaded={(size) => {
          // «Reintentar» goes away with its notice: the focus it has goes to «Cerrar», where the viewer's keys work.
          if (stageRef.current?.contains(document.activeElement)) closeRef.current?.focus();
          setNatural(size);
        }}
      />
      <Footer image={image} onReport={onReport} />
    </Dialog.Content>
  );
}
