// The viewer's stage: the whole plate, as big as fits, with its highlight; a click (or Enter) zooms in where it was.
import { useRef } from 'react';
import type { ReactNode } from 'react';
import type { PlateResult } from '@qv/schema/plates';
import type { useSignedImage } from '../../../shared/hooks/useSignedImage';
import type { Point } from '../../../shared/lib/zoom';
import { MediaFallback } from '../../../shared/ui/MediaFallback';
import { useBoxSize } from '../hooks/useBoxSize';
import { plateViewerStrings as s } from './strings/PlateViewer.strings';

/** The stage's padding on each side (p-4). */
const PAD = 16;

export function ViewerStage({
  plate,
  image,
  title,
  onZoom,
  children,
}: {
  plate: Pick<PlateResult, 'width' | 'height'>;
  image: ReturnType<typeof useSignedImage>;
  title: string;
  onZoom: (at: Point) => void;
  /** The highlight. */
  children: ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const box = useBoxSize(stageRef);
  const scale = box
    ? Math.max(
        0,
        Math.min((box.width - 2 * PAD) / plate.width, (box.height - 2 * PAD) / plate.height),
      )
    : 0;
  return (
    <div
      ref={stageRef}
      className="relative grid h-[55dvh] min-h-0 flex-none place-items-center overflow-hidden bg-[#e9eef0] p-4 md:h-auto md:flex-auto dark:bg-[#050b0d]"
    >
      {image.failure ? (
        <MediaFallback
          alt={title}
          width={plate.width * scale}
          height={plate.height * scale}
          retrying={image.failure.retrying}
          onRetry={image.retry}
        />
      ) : (
        <button
          type="button"
          aria-label={s.zoom}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            // From the keyboard (no pointer), the middle.
            const pointed = e.detail > 0 && r.width > 0 && r.height > 0;
            onZoom(
              pointed
                ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
                : { x: 0.5, y: 0.5 },
            );
          }}
          style={{ width: plate.width * scale, height: plate.height * scale }}
          className="relative cursor-zoom-in bg-white shadow-[0_2px_18px_rgba(0,0,0,.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {image.src ? (
            <img
              key={image.attempt}
              src={image.src}
              alt={title}
              draggable={false}
              onError={image.onError}
              onLoad={image.onLoad}
              className="absolute inset-0 size-full"
            />
          ) : null}
          {children}
        </button>
      )}
    </div>
  );
}
