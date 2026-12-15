// How the curriculum names its semesters, years, areas, credits and courses.
import { CurriculumArea } from '@qv/schema/curriculum';
import { namesStrings as s } from './strings/names.strings';

export const semesterName = (n: number) => s.semester(n);
export const yearName = (year: number) => {
  const word = s.years[year - 1];
  return word ? s.year(word) : s.nthYear(year);
};
export const areaName = (a: CurriculumArea) => s.areas[a];
export const creditsText = (n: number) => s.credits(n);
export const coursesText = (n: number) => s.courses(n);
export const CURRICULUM_AREAS = CurriculumArea.options;
