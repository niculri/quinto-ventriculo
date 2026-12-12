// Runs a SQL script through `psql` and gives back what it printed; neither the connection string nor its password
// ever shows in an error.
import { spawn } from 'node:child_process';

/** A password with a stray `%` cannot be decoded: it is hidden as written. */
const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** psql sometimes repeats the connection string in an error (a malformed URI): neither it nor its password is shown. */
export function withoutSecrets(text: string, url: string): string {
  const password = /^[a-z]+:\/\/[^:@/]*:([^@]+)@/i.exec(url)?.[1];
  const clean = text.replaceAll(url, '<cadena de conexión>');
  if (!password) return clean;
  return clean.replaceAll(password, '***').replaceAll(decoded(password), '***');
}

/** Unaligned, without headers, stopping at the first error; the text is read as UTF-8 whatever the machine's locale. */
export function runPsql(url: string, script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const psql = spawn('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', url, '-f', '-'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PGCLIENTENCODING: 'UTF8', PGCONNECT_TIMEOUT: '20' },
    });
    let out = '';
    let err = '';
    psql.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()));
    psql.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()));
    psql.on('error', (e) => reject(new Error(withoutSecrets(e.message, url))));
    psql.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else {
        const said = err.trim() || `psql terminó con el código ${String(code)}`;
        reject(new Error(withoutSecrets(said, url)));
      }
    });
    psql.stdin.end(script);
  });
}
