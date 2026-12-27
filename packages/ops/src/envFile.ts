// Reads one value of an env file, for the commands that take their settings from `.env.cloud`.

/** The value of `KEY=value` (`export` and quotes allowed); null when it is not there or is empty. */
export function envFileValue(text: string, key: string): string | null {
  const match = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=(.*)$`, 'm').exec(text);
  if (!match) return null;
  const value = match[1]!.trim().replace(/^(['"])(.*)\1$/, '$2');
  return value === '' ? null : value;
}
