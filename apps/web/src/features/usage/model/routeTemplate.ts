// Normalizes a URL pathname into a safe anonymous route template (no slugs, IDs or query strings).

const STATIC_ROOTS = new Set([
  '/',
  '/home',
  '/courses',
  '/plates',
  '/search',
  '/news',
  '/help',
  '/settings',
  '/admin',
  '/privacy',
  '/terms',
  '/about',
  '/licenses',
]);

const COURSE_RULES: readonly [RegExp, string][] = [
  [/^$/, '/semesters/:n/courses/:course'],
  [/^\/notes\//, '/semesters/:n/courses/:course/notes/:note'],
  [/^\/tests\//, '/semesters/:n/courses/:course/tests/:test'],
  [/\/gymkana\/write/, '/semesters/:n/courses/:course/gymkana/write'],
  [/\/gymkana/, '/semesters/:n/courses/:course/gymkana'],
  [/\/anki\/.*\/study$/, '/semesters/:n/courses/:course/anki/study'],
  [/\/anki\/.*\/review$/, '/semesters/:n/courses/:course/anki/review'],
  [/^\/anki/, '/semesters/:n/courses/:course/anki'],
];

function courseTemplate(rest: string): string {
  for (const [pattern, template] of COURSE_RULES) {
    if (pattern.test(rest)) return template;
  }
  return '/semesters/:n/courses/:course/other';
}

export function routeTemplate(pathname: string): string {
  const clean = pathname.replace(/[?#].*$/, '');
  if (STATIC_ROOTS.has(clean)) return clean;
  if (clean.startsWith('/admin/')) return '/admin/:section';
  if (clean.startsWith('/settings/')) return '/settings/:section';
  const course = /^\/semesters\/\d+\/courses\/[^/]+/.exec(clean);
  if (course) return courseTemplate(clean.slice(course[0].length));
  if (/^\/semesters\/\d+$/.test(clean)) return '/semesters/:n';
  return '/other';
}
