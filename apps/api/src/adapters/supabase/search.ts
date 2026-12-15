// The search of the notes on the content database, leaving out the courses turned off.
import { SearchResult } from '@qv/schema';
import type { SchemaClient } from './client';
import { unwrap } from './unwrap';

export async function searchNotes(
  db: SchemaClient,
  query: string,
  limit: number,
  excluded: readonly string[],
): Promise<SearchResult[]> {
  // The call that does not name courses is the one a database before the switch for courses has.
  const r = excluded.length
    ? await db.rpc('search_notes_except', {
        query,
        max_results: limit,
        excluded_courses: [...excluded],
      })
    : await db.rpc('search_notes', { query, max_results: limit });
  return unwrap(r, 'search').map((row) =>
    SearchResult.parse({
      noteId: row.note_id,
      noteSlug: row.note_slug,
      noteTitle: row.note_title,
      courseName: row.course_name,
      anchor: row.anchor,
      section: row.section,
      snippet: row.snippet,
      score: row.score,
    }),
  );
}
