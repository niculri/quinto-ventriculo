// What the curriculum's page draws and does: the map's geometry, the selected course and its chain, the look and
// status of each card with «Mi avance», the area filter, Escape to let go (or `onEscape`), and the changes of status.
import { useEffect, useEffectEvent, useState } from 'react';
import type { Catalog } from '@qv/schema';
import type { Curriculum, CurriculumCourse } from '@qv/schema/curriculum';
import { courseHasMaterial, semesterHasMaterial } from '@qv/schema/http';
import { paths } from '../../../shared/lib/paths';
import { isBlocked, missingFor } from '../model/eligibility';
import { chainAfter, chainBefore, curriculumGraph, highlightOf } from '../model/graph';
import { coursesIn, curriculumLayout, traces } from '../model/layout';
import { groupTarget, nextStatus } from '../model/status';
import type { CurriculumStatus } from '../model/status';
import { useCurriculumProgress } from './useCurriculumProgress';
import { useShowProgress } from './useShowProgress';

export type CardLook = 'passed' | 'studying' | 'available' | 'blocked' | 'plain';
export type AreaFilter = CurriculumCourse['area'] | 'all';

/** `onEscape`: what Escape does with no course selected (at full width, it leaves). */
export function useCurriculumMap(curriculum: Curriculum, catalog: Catalog, onEscape: () => void) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<string | null>(null);
  const [area, setArea] = useState<AreaFilter>('all');
  const [showProgress, setShowProgress] = useShowProgress();
  const avance = useCurriculumProgress(curriculum, catalog);
  // A menu or a dialog that Escape closes marks the key as used (Radix prevents its default): the course stays.
  const letGo = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (selected === null) onEscape();
    else setSelected(null);
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => letGo(e);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const graph = curriculumGraph(curriculum.courses);
  const layout = curriculumLayout(curriculum.courses, curriculum.cycles);
  const byId = new Map(curriculum.courses.map((c) => [c.id, c]));
  const catalogCourses = new Map(catalog.semesters.flatMap((x) => x.courses).map((c) => [c.id, c]));
  const ready = showProgress && avance.ready ? avance : null;
  const progress = ready ? ready.progress : null;
  const statusOf = progress ? (id: string) => progress.statuses.get(id)! : null;
  // The squares, the status buttons and the bands' buttons are only there with «Mi avance» shown and read.
  const change = (id: string, to: CurriculumStatus) => ready!.change(id, to);
  const group = (semesters: number[], value: CurriculumStatus, label: string) => {
    const ids = coursesIn(curriculum.courses, semesters);
    ready!.changeGroup(ids, groupTarget(ids.map(statusOf!), value), label);
  };

  return {
    graph,
    layout,
    traces: traces(graph, layout),
    highlight: highlightOf(graph, selected),
    selected,
    dialog,
    area,
    setArea,
    showProgress,
    setShowProgress,
    progress,
    statusOf,
    avance,
    lookOf: (id: string): CardLook => {
      if (!progress || !statusOf) return 'plain';
      const st = statusOf(id);
      if (st !== 'new') return st;
      return isBlocked(progress, id) ? 'blocked' : 'available';
    },
    faded: (id: string) => area !== 'all' && byId.get(id)!.area !== area,
    semesterHref: (n: number) => {
      const semester = catalog.semesters.find((x) => x.number === n);
      return semester && semesterHasMaterial(catalog, semester) ? paths.semester(n) : null;
    },
    /** What the details of a course show besides the course itself. */
    detailsOf: (course: CurriculumCourse) => {
      const inCatalog = catalogCourses.get(course.id);
      return {
        requires: course.requires.map((r) => byId.get(r)!),
        opens: graph.opens.get(course.id)!.map((o) => byId.get(o)!),
        chain: {
          before: chainBefore(graph, course.id).size,
          after: chainAfter(graph, course.id).size,
        },
        mine: statusOf
          ? {
              status: statusOf(course.id),
              missing: missingFor(curriculum, statusOf, course.id),
            }
          : null,
        note: course.area === 'internships' ? curriculum.internshipNote : null,
        href: inCatalog && courseHasMaterial(catalog, inCatalog) ? paths.course(inCatalog) : null,
      };
    },
    courseOf: (id: string | null) => (id ? byId.get(id) : undefined),
    select: (id: string | null) => {
      setSelected(id);
      if (dialog !== null && id !== null) setDialog(id);
    },
    openDetails: (id: string) => {
      setSelected(id);
      setDialog(id);
    },
    closeDetails: () => setDialog(null),
    change,
    cycle: (id: string) => change(id, nextStatus(statusOf!(id))),
    semester: (n: number, to: CurriculumStatus, label: string) => group([n], to, label),
    year: (year: number, label: string) => group([2 * year - 1, 2 * year], 'passed', label),
  };
}
