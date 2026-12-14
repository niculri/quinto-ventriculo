// A course of the curriculum: a card of a fixed size with its name, code and credits, its area as a stripe, and with
// «Mi avance» its status (a square that changes it) and, in red, that it cannot be taken yet.
import { Check, Info } from 'lucide-react';
import type { CurriculumArea, CurriculumCourse } from '@qv/schema/curriculum';
import { CARD } from '../model/layout';
import { creditsText, semesterName } from '../model/names';
import type { CurriculumStatus } from '../model/status';
import type { CardLook } from '../hooks/useCurriculumMap';
import { courseCardStrings as s } from './strings/CourseCard.strings';

export const AREA_STRIPE: Record<CurriculumArea, string> = {
  'basic-sciences': 'bg-area-basic',
  'public-health': 'bg-area-health',
  humanities: 'bg-area-humanities',
  clinical: 'bg-area-clinical',
  internships: 'bg-area-internships',
  other: 'bg-area-other',
};

/** The square and the «i» are 24 px and answer to a finger 44 px wide and high, past what is drawn. */
const FINGER = 'after:absolute after:-inset-2.5';

/** Longer names go in smaller letters, so that every card keeps its size. */
const LONG_NAME = 40;

const LOOK: Record<CardLook, string> = {
  passed: 'border-ok bg-ok-soft',
  studying: 'border-studying bg-surface',
  available: 'border-dashed border-brand bg-surface',
  blocked: 'border-mal bg-mal-soft',
  plain: 'border-border bg-surface',
};

const STATE_TEXT: Partial<Record<CardLook, string>> = {
  blocked: s.blocked,
  available: s.available,
};

function Square({ status }: { status: CurriculumStatus }) {
  if (status === 'passed') {
    return (
      <span className="flex size-4 items-center justify-center rounded bg-ok text-surface">
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span
      className={`block size-4 rounded border-2 ${status === 'studying' ? 'border-studying bg-linear-to-br from-studying from-50% to-transparent to-50%' : 'border-border-strong'}`}
    />
  );
}

export function CourseCard({
  course,
  x,
  y,
  look,
  status,
  selected,
  faded,
  onSelect,
  onCycle,
  onDetails,
}: {
  course: CurriculumCourse;
  x: number;
  y: number;
  look: CardLook;
  /** Null without «Mi avance». */
  status: CurriculumStatus | null;
  selected: boolean;
  faded: boolean;
  onSelect: () => void;
  onCycle: () => void;
  onDetails: () => void;
}) {
  const credits = creditsText(course.credits);
  const facts = course.code ? `${course.code} · ${credits}` : credits;
  const state = status ? (STATE_TEXT[look] ?? s.statusOf(status)) : null;
  return (
    <div
      className={`absolute overflow-hidden rounded-lg border-2 transition-opacity ${LOOK[look]} ${selected ? 'ring-2 ring-brand ring-offset-2 ring-offset-bg' : ''} ${faded ? 'opacity-35' : ''}`}
      style={{ left: x, top: y, width: CARD.width, height: CARD.height }}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${AREA_STRIPE[course.area]}`}
      />
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="absolute inset-0 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <span className="sr-only">
          {s.card(course.name, semesterName(course.semester), facts, state)}
        </span>
        <span aria-hidden="true" className="flex h-full flex-col justify-between py-1.5 pr-7 pl-3">
          <span
            className={`line-clamp-3 font-medium leading-tight ${course.name.length > LONG_NAME ? 'text-[11px]' : 'text-[13px]'}`}
          >
            {course.name}
          </span>
          <span className="text-[11px] text-muted">{facts}</span>
        </span>
      </button>
      {status ? (
        <button
          type="button"
          onClick={onCycle}
          aria-label={s.square(course.name, status)}
          className={`absolute top-1 right-1 flex size-6 items-center justify-center rounded ${FINGER}`}
        >
          <Square status={status} />
        </button>
      ) : null}
      <button
        type="button"
        onClick={onDetails}
        aria-label={s.details(course.name)}
        className={`absolute right-1 bottom-1 flex size-6 items-center justify-center rounded text-muted hover:text-ink xl:hidden ${FINGER}`}
      >
        <Info className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
