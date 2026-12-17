// Over the curriculum: «Mi avance», the area filter, «Ver a lo ancho» (with the map's size there), a short legend
// and, with «Mi avance», how far the student is.
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Select } from '../../../shared/ui/Select';
import type { SelectOption } from '../../../shared/ui/Select';
import { Switch } from '../../../shared/ui/Switch';
import type { AreaFilter } from '../hooks/useCurriculumMap';
import type { CurriculumProgress } from '../model/eligibility';
import { CURRICULUM_AREAS, areaName } from '../model/names';
import { AREA_STRIPE } from './CourseCard';
import { curriculumControlsStrings as s } from './strings/CurriculumControls.strings';

// At an end a step is aria-disabled, not disabled: a disabled button would lose the focus.
const TOOL =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-sm font-medium hover:bg-surface-2 aria-disabled:pointer-events-none aria-disabled:opacity-40';

export interface WideControl {
  on: boolean;
  toggle: () => void;
  /** Only at full width: the map's size and its steps (null at an end). */
  zoom: { percent: number; smaller: (() => void) | null; larger: (() => void) | null } | null;
}

const STATUS_KEYS = [
  ['border-ok bg-ok-soft', s.passed],
  ['border-studying bg-surface', s.studying],
  ['border-dashed border-brand bg-surface', s.available],
  ['border-mal bg-mal-soft', s.blocked],
] as const;

export function CurriculumControls({
  showProgress,
  onShowProgress,
  area,
  onArea,
  progress,
  wide,
}: {
  showProgress: boolean;
  onShowProgress: (on: boolean) => void;
  area: AreaFilter;
  onArea: (area: AreaFilter) => void;
  progress: CurriculumProgress | null;
  wide: WideControl;
}) {
  const options: SelectOption<AreaFilter>[] = [
    { value: 'all', label: s.allAreas },
    ...CURRICULUM_AREAS.map((a) => ({ value: a, label: areaName(a) })),
  ];
  return (
    <div className="mb-3 flex flex-col gap-3">
      {/* What the student has on the left, the buttons on the right: at full width «Cerrar» ends up in the corner. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Summary progress={progress} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <label className="flex items-center gap-2.5 text-sm font-medium">
            <Switch label={s.progress} checked={showProgress} onChange={onShowProgress} />
            <span aria-hidden="true">{s.progress}</span>
          </label>
          <Select label={s.area} value={area} options={options} onChange={onArea} />
          <WideTools wide={wide} />
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {CURRICULUM_AREAS.map((a) => (
          <li key={a} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-3 w-1 rounded-full ${AREA_STRIPE[a]}`} />
            {areaName(a)}
          </li>
        ))}
        {showProgress
          ? STATUS_KEYS.map(([look, label]) => (
              <li key={label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-3 rounded-sm border-2 ${look}`} />
                {label}
              </li>
            ))
          : null}
      </ul>
    </div>
  );
}

/** The hint keeps its place, invisible, under the summary (always shorter): the map does not move when it comes. */
function Summary({ progress }: { progress: CurriculumProgress | null }) {
  return (
    <div className="grid min-w-0 flex-1 basis-72 text-sm text-muted">
      <p
        className={`col-start-1 row-start-1 ${progress ? 'invisible' : ''}`}
        aria-hidden={progress !== null}
      >
        {s.hint}
      </p>
      {progress ? (
        <p className="col-start-1 row-start-1">
          {s.summary(
            progress.passedCredits,
            progress.totalCredits,
            progress.studying,
            progress.available,
          )}
        </p>
      ) : null}
    </div>
  );
}

function WideTools({ wide: { on, toggle, zoom } }: { wide: WideControl }) {
  return (
    <div className="flex items-center gap-2">
      {zoom ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={s.smaller}
            className={`${TOOL} w-8 px-0`}
            aria-disabled={!zoom.smaller}
            onClick={zoom.smaller ?? undefined}
          >
            <ZoomOut aria-hidden="true" className="size-4" />
          </button>
          <span className="w-11 text-center text-sm text-muted tabular-nums">
            {s.percent(zoom.percent)}
          </span>
          <button
            type="button"
            aria-label={s.larger}
            className={`${TOOL} w-8 px-0`}
            aria-disabled={!zoom.larger}
            onClick={zoom.larger ?? undefined}
          >
            <ZoomIn aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}
      {on ? (
        // At full width it closes like a window: an «×» in the top right corner.
        <button
          type="button"
          aria-label={s.leaveWide}
          title={s.leaveWide}
          className={`${TOOL} ml-2 w-8 px-0`}
          onClick={toggle}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <button type="button" className={TOOL} onClick={toggle}>
          <Maximize2 aria-hidden="true" className="size-4" />
          {s.wide}
        </button>
      )}
    </div>
  );
}
