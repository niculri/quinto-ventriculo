// The private `content/` as it is today: the credits' permissions, and the manifest with its taxonomies.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CREDITS_FILE, checkCredits } from '../credits';
import { readManifest } from '../manifest/read';
import { privateMaterial } from '../privateFolder';

const PRIVATE = privateMaterial();

describe.skipIf(!PRIVATE.content)('the private content/', () => {
  it('its credits.json names nobody without a dated permission', () => {
    const file = join(PRIVATE.content!, CREDITS_FILE);
    expect(existsSync(file)).toBe(true);
    const today = new Date().toISOString().slice(0, 10);
    expect(checkCredits(JSON.parse(readFileSync(file, 'utf8')), today)).toEqual([]);
  });

  it('it reads, and each taxonomy it has is of an assessment of the catalog', async () => {
    const m = await readManifest(PRIVATE.content!);
    const assessments = new Set(m.catalog.assessments.map((a) => a.id));
    for (const t of m.taxonomies ?? []) {
      expect(assessments.has(t.assessmentId)).toBe(true);
      expect(t.map.taxonomyVersion).toBe(t.taxonomy.version);
    }
  });
});
