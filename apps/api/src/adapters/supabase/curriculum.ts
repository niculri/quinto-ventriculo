// The degree's curriculum on the content database: its one document, or null while none is saved.
import { Curriculum } from '@qv/schema/curriculum';
import type { SchemaClient } from './client';
import { unwrap } from './unwrap';

export async function readCurriculum(db: SchemaClient): Promise<Curriculum | null> {
  const row = unwrap(await db.rpc('curriculum'), 'curriculum');
  return row ? Curriculum.parse(row) : null;
}
