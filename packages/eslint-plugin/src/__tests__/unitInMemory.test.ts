// The rule that keeps a unit test in memory: what it may not import, and which files it looks at.
import { unitInMemory } from '../unitInMemory.js';
import { code } from './ruleTester';

const filename = 'src/__tests__/decks.test.ts';
const outside = (source: string) => [{ messageId: 'outside', data: { source } }];

code.run('qv/unit-in-memory', unitInMemory, {
  valid: [
    { code: "import { join } from 'node:path';", filename },
    { code: "import type { PGlite } from '@electric-sql/pglite';", filename },
    { code: 'await import(name);', filename },
    { code: "import fs from 'node:fs';", filename: 'src/__tests__/decks.integration.test.ts' },
    { code: "import fs from 'node:fs';", filename: 'src/decks.ts' },
  ],
  invalid: [
    { code: "import fs from 'node:fs';", filename, errors: outside('node:fs') },
    { code: "import { tmpdir } from 'os';", filename, errors: outside('os') },
    { code: "import { Pool } from 'pg';", filename, errors: outside('pg') },
    {
      code: "import { createDatabase } from '../../../db/tests/pglite';",
      filename: 'src/__tests__/Card.test.tsx',
      errors: outside('../../../db/tests/pglite'),
    },
    { code: "await import('node:net');", filename, errors: outside('node:net') },
  ],
});
