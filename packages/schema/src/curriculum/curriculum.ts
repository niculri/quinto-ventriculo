// The degree's curriculum: every course of the fourteen semesters with its credits and what it requires, as the
// importer writes it and `GET /api/curriculum` gives it.
import { z } from 'zod';
import { Slug } from '../content/content';

/** Courses the catalog does not have (no notes are made of them), with ids of their own that are never reused. */
export const OWN_COURSE_IDS = [
  'formacion-general-1',
  'formacion-general-2',
  'formacion-general-3',
  'ingles-1',
  'ingles-2',
  'ingles-3',
] as const;

export const CurriculumArea = z.enum([
  'basic-sciences',
  'public-health',
  'humanities',
  'clinical',
  'internships',
  'other',
]);
export type CurriculumArea = z.infer<typeof CurriculumArea>;

const semester = z.number().int().min(1).max(14);
const credits = z.number().int().min(0).max(500);

export const CurriculumCourse = z.object({
  id: Slug,
  name: z.string().trim().min(1).max(120),
  /** The university's code; null for a course chosen among several (electives, general education). */
  code: z.string().trim().min(1).max(20).nullable(),
  credits,
  semester,
  position: z.number().int().min(1).max(30),
  area: CurriculumArea,
  /** Ids of the courses that have to be passed before. */
  requires: z.array(Slug).max(30),
  /** Credits passed it asks for besides its courses. */
  minCredits: credits.optional(),
});
export type CurriculumCourse = z.infer<typeof CurriculumCourse>;

export const CurriculumCycle = z.object({
  name: z.string().trim().min(1).max(80),
  degree: z.string().trim().min(1).max(120),
  credits,
  years: z.array(z.number().int().min(1).max(7)).min(1).max(7),
});
export type CurriculumCycle = z.infer<typeof CurriculumCycle>;

/** What is wrong with a curriculum: a repeated id or place, a course required that is not in it, an arrow backwards. */
export function curriculumProblems(courses: readonly CurriculumCourse[]): string[] {
  const byId = new Map<string, CurriculumCourse>();
  const places = new Set<string>();
  const problems: string[] = [];
  for (const c of courses) {
    if (byId.has(c.id)) problems.push(`${c.id} is twice`);
    byId.set(c.id, c);
    const place = `${String(c.semester)}:${String(c.position)}`;
    if (places.has(place))
      problems.push(`${c.id} shares semester ${place.replace(':', ', position ')}`);
    places.add(place);
  }
  for (const c of courses) {
    if (new Set(c.requires).size !== c.requires.length)
      problems.push(`${c.id} requires a course twice`);
    for (const r of c.requires) {
      const before = byId.get(r);
      if (!before) problems.push(`${c.id} requires ${r}, which is not in the curriculum`);
      else if (before.semester >= c.semester) problems.push(`${c.id} requires ${r}, not before it`);
    }
  }
  return problems;
}

export const Curriculum = z
  .object({
    /** Where it comes from, said as the page says it. */
    source: z.string().trim().min(1).max(300),
    reviewedOn: z.iso.date(),
    internshipNote: z.string().trim().max(400).nullable(),
    cycles: z.array(CurriculumCycle).max(5),
    courses: z.array(CurriculumCourse).min(1).max(150),
  })
  .superRefine((value, ctx) => {
    for (const message of curriculumProblems(value.courses)) {
      ctx.addIssue({ code: 'custom', path: ['courses'], message });
    }
  });
export type Curriculum = z.infer<typeof Curriculum>;

/**
 * What does not match the site's catalog: a course of the catalog missing, a course of its own the curriculum may not
 * have, or one of those ids taken by the catalog (its progress would go to another course).
 */
export function curriculumCatalogProblems(
  curriculum: Curriculum,
  catalogIds: readonly string[],
): string[] {
  const catalog = new Set(catalogIds);
  const own = new Set<string>(OWN_COURSE_IDS);
  const mine = new Set(curriculum.courses.map((c) => c.id));
  return [
    ...catalogIds
      .filter((id) => own.has(id))
      .map((id) => `the catalog uses ${id}, kept for the curriculum`),
    ...catalogIds
      .filter((id) => !mine.has(id))
      .map((id) => `${id} of the catalog is not in the curriculum`),
    ...[...mine]
      .filter((id) => !catalog.has(id) && !own.has(id))
      .map((id) => `${id} is neither in the catalog nor one of the curriculum's own courses`),
  ];
}
