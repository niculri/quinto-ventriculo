// A test's database as AWS has it: with the migrations that are only of there.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';

export async function applyAws(db: PGlite, name: 'users' | 'content'): Promise<void> {
  const folder = join(import.meta.dirname, '..', name, 'aws');
  for (const file of readdirSync(folder).sort())
    await db.exec(readFileSync(join(folder, file), 'utf8'));
}
