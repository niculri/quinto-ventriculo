// «La carrera» with a curriculum: the controls and the map, the course's details (right column, or the «i» dialog),
// the notices, and the map at the window's full width («Ver a lo ancho»), with the details beside it there.
import { useState } from 'react';
import type { Catalog } from '@qv/schema';
import type { Curriculum } from '@qv/schema/curriculum';
import { Rail } from '../../../shared/ui/Rail';
import { useCurriculumMap } from '../hooks/useCurriculumMap';
import { fitZoom, stepZoom } from '../model/zoom';
import { CourseDetails } from './CourseDetails';
import { CourseDetailsDialog } from './CourseDetailsDialog';
import { CurriculumBoard, PANEL } from './CurriculumBoard';
import { CurriculumToasts } from './CurriculumToasts';
import { courseDetailsDialogStrings } from './strings/CourseDetailsDialog.strings';

export function CurriculumView({
  curriculum,
  catalog,
  wide,
  onWide,
}: {
  curriculum: Curriculum;
  catalog: Catalog;
  wide: boolean;
  onWide: (on: boolean) => void;
}) {
  const m = useCurriculumMap(curriculum, catalog, () => onWide(false));
  const [zoom, setZoom] = useState(1);
  const toggle = () => {
    if (!wide) setZoom(fitZoom(window.innerHeight, m.layout.height));
    onWide(!wide);
  };
  const details = (id: string | null) => {
    const course = m.courseOf(id);
    if (!course) return null;
    return (
      <CourseDetails
        course={course}
        {...m.detailsOf(course)}
        onSelect={m.select}
        onChange={(to) => m.change(course.id, to)}
      />
    );
  };
  const panel = details(m.selected) ?? (
    <p className="text-sm text-muted">{courseDetailsDialogStrings.railHint}</p>
  );
  const step = (by: -1 | 1) => {
    const next = stepZoom(zoom, by);
    return next === null ? null : () => setZoom(next);
  };
  return (
    <>
      <CurriculumBoard
        curriculum={curriculum}
        m={m}
        panel={panel}
        wide={{
          on: wide,
          toggle,
          zoom: wide
            ? { percent: Math.round(zoom * 100), smaller: step(-1), larger: step(1) }
            : null,
        }}
        scale={wide ? zoom : 1}
      />
      <Rail>
        <div className={PANEL}>{panel}</div>
      </Rail>
      <CourseDetailsDialog open={m.dialog !== null} onClose={m.closeDetails}>
        {details(m.dialog)}
      </CourseDetailsDialog>
      <CurriculumToasts avance={m.avance} />
    </>
  );
}
