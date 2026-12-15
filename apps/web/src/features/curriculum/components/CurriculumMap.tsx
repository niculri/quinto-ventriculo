// The curriculum as a map that scrolls in its box (sideways in the page, both ways and at a chosen size in full
// screen): the bands, the arrows under the cards and the cards; a touch on the empty space lets go of the course.
import { Fragment } from 'react';
import type { ReactNode } from 'react';
import type { Curriculum } from '@qv/schema/curriculum';
import type { CurriculumGraph, Highlight } from '../model/graph';
import type { CurriculumLayout, Traces } from '../model/layout';
import { groupState } from '../model/status';
import type { CurriculumStatus } from '../model/status';
import { CourseCard } from './CourseCard';
import type { CardLook } from '../hooks/useCurriculumMap';
import { CurriculumArrows } from './CurriculumArrows';
import { CycleBands, SemesterBand, YearBand } from './CurriculumHeaders';
import { coursesIn, yearOf } from '../model/layout';
import { curriculumMapStrings as s } from './strings/CurriculumMap.strings';

export interface MapActions {
  select: (id: string | null) => void;
  cycle: (id: string) => void;
  details: (id: string) => void;
  semester: (semester: number, to: CurriculumStatus, label: string) => void;
  year: (year: number, label: string) => void;
}

export function CurriculumMap({
  curriculum,
  layout,
  graph,
  traces,
  highlight,
  selected,
  lookOf,
  statusOf,
  faded,
  semesterHref,
  actions,
  fill = false,
  scale = 1,
}: {
  curriculum: Curriculum;
  layout: CurriculumLayout;
  graph: CurriculumGraph;
  traces: Traces;
  highlight: Highlight | null;
  selected: string | null;
  lookOf: (id: string) => CardLook;
  /** Null without «Mi avance». */
  statusOf: ((id: string) => CurriculumStatus) | null;
  faded: (id: string) => boolean;
  semesterHref: (semester: number) => string | null;
  actions: MapActions;
  /** In full screen: the map takes the height left and scrolls both ways. */
  fill?: boolean;
  scale?: number;
}) {
  const groupOf = statusOf
    ? (semesters: number[], value: CurriculumStatus) =>
        groupState(coursesIn(curriculum.courses, semesters).map(statusOf), value)
    : null;
  return (
    <section
      aria-label={s.label}
      className={`rounded-xl border border-border bg-bg ${fill ? 'min-h-0 flex-1 overflow-auto overscroll-contain' : 'overflow-x-auto overscroll-x-contain'}`}
      onClick={(e) => {
        if (e.target instanceof Element && !e.target.closest('button, a')) actions.select(null);
      }}
    >
      <Scaled width={layout.width} height={layout.height} scale={scale}>
        <CycleBands layout={layout} />
        <CurriculumArrows
          width={layout.width}
          height={layout.height}
          traces={traces}
          knots={graph.knots}
          highlight={highlight}
          faded={faded}
        />
        {/* Column by column, so that the keyboard and a screen reader reach each semester's buttons right before its
          courses, not all the bands before the first course. */}
        {layout.semesters.map(({ semester, x, credits }) => (
          <Fragment key={semester}>
            {semester % 2 === 1 ? (
              <YearBand
                band={layout.years[yearOf(semester) - 1]!}
                groupOf={groupOf}
                onYear={actions.year}
              />
            ) : null}
            <SemesterBand
              semester={semester}
              x={x}
              credits={credits}
              href={semesterHref(semester)}
              groupOf={groupOf}
              onSemester={actions.semester}
            />
            <SemesterCourses
              courses={curriculum.courses}
              semester={semester}
              layout={layout}
              selected={selected}
              lookOf={lookOf}
              statusOf={statusOf}
              hidden={(id) => faded(id) || (highlight !== null && !highlight.courses.has(id))}
              actions={actions}
            />
          </Fragment>
        ))}
      </Scaled>
    </section>
  );
}

function SemesterCourses({
  courses,
  semester,
  layout,
  selected,
  lookOf,
  statusOf,
  hidden,
  actions,
}: {
  courses: Curriculum['courses'];
  semester: number;
  layout: CurriculumLayout;
  selected: string | null;
  lookOf: (id: string) => CardLook;
  statusOf: ((id: string) => CurriculumStatus) | null;
  /** Out of the area chosen, or out of the selected course's chain. */
  hidden: (id: string) => boolean;
  actions: MapActions;
}) {
  return courses
    .filter((c) => c.semester === semester)
    .sort((a, b) => a.position - b.position)
    .map((c) => {
      const at = layout.card.get(c.id)!;
      return (
        <CourseCard
          key={c.id}
          course={c}
          x={at.x}
          y={at.y}
          look={lookOf(c.id)}
          status={statusOf ? statusOf(c.id) : null}
          selected={selected === c.id}
          faded={hidden(c.id)}
          onSelect={() => actions.select(selected === c.id ? null : c.id)}
          onCycle={() => actions.cycle(c.id)}
          onDetails={() => actions.details(c.id)}
        />
      );
    });
}

/** The map drawn at its size, shrunk as a whole in full screen, in a box of the size it takes then (to scroll). */
function Scaled({
  width,
  height,
  scale,
  children,
}: {
  width: number;
  height: number;
  scale: number;
  children: ReactNode;
}) {
  return (
    <div className="m-4" style={{ width: width * scale, height: height * scale }}>
      <div
        className="relative origin-top-left"
        style={{ width, height, transform: scale === 1 ? undefined : `scale(${String(scale)})` }}
      >
        {children}
      </div>
    </div>
  );
}
