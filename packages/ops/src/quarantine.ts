// The limits of quarantine.json: few tests, for few days, each with its pending number; after that the CI fails.

export const QUARANTINE_FILE = 'quarantine.json';
const MAX_TESTS = 3;
const MAX_DAYS = 7;
const DAY = 86_400_000;

interface Entry {
  file: string;
  test: string;
  since: string;
  pending: string;
}

export interface QuarantineResult {
  ok: boolean;
  lines: string[];
}

export function checkQuarantine(
  text: string,
  now: number,
  exists: (path: string) => boolean,
): QuarantineResult {
  const list = readList(text);
  if (!list) {
    return {
      ok: false,
      lines: [
        `${QUARANTINE_FILE} tiene que ser una lista de { "file", "test", "since": "AAAA-MM-DD", "pending": "QV-B000" }.`,
      ],
    };
  }
  const problems: string[] = [];
  if (list.length > MAX_TESTS) {
    problems.push(`Hay ${list.length} pruebas en cuarentena y el máximo es ${MAX_TESTS}.`);
  }
  for (const { file, test, since, pending } of list) {
    const name = `${pending} · ${file} > ${test}`;
    const days = Math.floor((now - Date.parse(since)) / DAY);
    if (!exists(file)) problems.push(`${name}: ese archivo no existe.`);
    if (days < 0) problems.push(`${name}: parte en una fecha que no ha llegado (${since}).`);
    if (days > MAX_DAYS) {
      problems.push(`${name}: lleva ${days} días y el máximo es ${MAX_DAYS}. Arregla la causa.`);
    }
  }
  return problems.length > 0
    ? { ok: false, lines: problems }
    : { ok: true, lines: [`Cuarentena: ${list.length} de ${MAX_TESTS} pruebas.`] };
}

function readList(text: string): Entry[] | null {
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list) && list.every(isEntry) ? list : null;
  } catch {
    return null;
  }
}

function isEntry(value: unknown): value is Entry {
  const { file, test, since, pending } = Object(value) as Record<string, unknown>;
  return (
    typeof file === 'string' &&
    typeof test === 'string' &&
    typeof since === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(since) &&
    !Number.isNaN(Date.parse(since)) &&
    typeof pending === 'string' &&
    /^QV-B\d{3,}$/.test(pending)
  );
}
