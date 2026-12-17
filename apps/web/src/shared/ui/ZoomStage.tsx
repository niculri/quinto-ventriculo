// The stage of a zoomable image: the picture (and what is drawn over it) placed by the zoom, with pinch, drag, double tap
// and wheel; a notice to try again when it does not load. The full-screen viewer and the atlas's viewer use it.
import { QueryClientContext } from '@tanstack/react-query';
import { use } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { useImageZoom } from '../hooks/useImageZoom';
import { useViewerImage } from '../hooks/useViewerImage';
import { renewFromCache } from '../lib/mediaRenewal';
import type { Size } from '../lib/zoom';
import { MediaFallback } from './MediaFallback';

export interface StageImage {
  src: string;
  alt: string;
  /** Drawn over the image, in its box, zoomed with it. */
  overlay?: ReactNode;
}

export function ZoomStage({
  image,
  natural,
  zoom,
  stageRef,
  onLoaded,
}: {
  image: StageImage;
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
