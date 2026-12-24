// `node .githooks/forbidden.mjs <remote>`: stops a push whose commits match a pattern of the private repository's
// tests/prohibidos.txt (one case-insensitive regular expression per line); without that list, nothing is checked.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PRIVATE_FOLDER_NAME = 'quinto-ventriculo-privado';
const LIST = join('tests', 'prohibidos.txt');
const MAX_SHOWN = 20;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

const git = (args, input) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
  });

/** Keeps the first letter and the domain: enough to find the email, not the datum itself. */
function maskEmails(text) {
  return text.replace(EMAIL, (email) => {
    const at = email.indexOf('@');
    return `${email[0]}•••${email.slice(at)}`;
  });
}

function readPatterns(file) {
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((text, i) => ({ line: i + 1, text: text.trim() }))
    .filter((p) => p.text && !p.text.startsWith('#'))
    .map((p) => {
      try {
        return { ...p, re: new RegExp(p.text, 'i') };
      } catch {
        throw new Error(`la línea ${p.line} de ${file} no es una expresión regular válida`);
      }
    });
}

/** Every commit the push sends, not only the final tree: a datum added and taken out stays public in the history. */
function commitsToPush(remote, refLines) {
  const commits = new Set();
  for (const line of refLines) {
    const [, localSha, , remoteSha] = line.trim().split(/\s+/);
    if (!localSha || /^0+$/.test(localSha)) continue;
    let list = null;
    if (remoteSha && !/^0+$/.test(remoteSha)) {
      try {
        list = git(['rev-list', `${remoteSha}..${localSha}`]);
      } catch {
        list = null; // the remote's commit is not here: fall back to what no remote-tracking ref has
      }
    }
    list ??= git(['rev-list', localSha, '--not', `--remotes=${remote}`]);
    for (const commit of list.split('\n').filter(Boolean)) commits.add(commit);
  }
  return [...commits];
}

/** [where, text] pairs: author and committer, message, paths and added lines (package-lock.json is skipped). */
function addedBy(commit, emptyTree) {
  const short = commit.slice(0, 7);
  const out = [];
  const meta = git(['log', '-1', '--format=%an%n%ae%n%cn%n%ce%n%B', commit]).split('\n');
  meta.forEach((text, i) =>
    out.push([`commit ${short}, ${i < 4 ? 'autor o committer' : 'mensaje'}`, text]),
  );
  const parent =
    git(['rev-list', '--parents', '-n', '1', commit]).trim().split(' ')[1] ?? emptyTree;
  const spec = ['--', '.', ':(exclude)package-lock.json'];
  for (const path of git(['diff', '--name-only', '--no-renames', parent, commit]).split('\n')) {
    if (path) out.push([`commit ${short}, nombre de archivo`, path]);
  }
  const patch = git([
    'diff',
    '-U0',
    '--no-color',
    '--no-ext-diff',
    '--no-renames',
    parent,
    commit,
    ...spec,
  ]);
  let file = '';
  let lineNo = 0;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line
        .slice(4)
        .replace(/^"?b\//, '')
        .replace(/"$/, '');
    } else if (line.startsWith('@@ ')) {
      lineNo = Number(/\+(\d+)/.exec(line)?.[1] ?? 0);
    } else if (line.startsWith('+')) {
      out.push([`commit ${short}, ${file}:${lineNo}`, line.slice(1)]);
      lineNo++;
    }
  }
  return out;
}

function main() {
  const remote = process.argv[2] ?? '';
  const top = git(['rev-parse', '--show-toplevel']).trim();
  const folder = resolve(process.env.QV_PRIVATE_DIR ?? join(top, '..', PRIVATE_FOLDER_NAME));
  const file = join(folder, LIST);
  if (!existsSync(file)) {
    if (process.env.QV_REQUIRE_PRIVATE === '1') {
      console.error(
        `pre-push: no está ${file}, así que no puedo revisar si el push trae datos prohibidos. El push se canceló.`,
      );
      return 1;
    }
    return 0;
  }
  const patterns = readPatterns(file);
  const refLines = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  const commits = commitsToPush(remote, refLines);
  const emptyTree = git(['hash-object', '-t', 'tree', '--stdin'], '').trim();
  const hits = [];
  for (const commit of commits) {
    for (const [where, text] of addedBy(commit, emptyTree)) {
      const p = patterns.find((x) => x.re.test(text));
      if (p) hits.push({ where, pattern: p.line, text: maskEmails(text).trim().slice(0, 160) });
    }
  }
  if (!hits.length) return 0;
  console.error('');
  console.error(
    `pre-push: lo que vas a empujar trae datos que no pueden ir a este repositorio (${hits.length}, según ${file}):`,
  );
  for (const h of hits.slice(0, MAX_SHOWN)) {
    console.error(`  ${h.where} · patrón de la línea ${h.pattern}: ${h.text}`);
  }
  if (hits.length > MAX_SHOWN) console.error(`  … y ${hits.length - MAX_SHOWN} más.`);
  console.error('');
  console.error(
    'El push se canceló. Sácalo de los commits (también de los anteriores al último: el historial es público) y',
  );
  console.error('vuelve a empujar. No uses --no-verify para esto.');
  return 1;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(
    `pre-push: no pude revisar los datos prohibidos: ${e instanceof Error ? e.message : e}`,
  );
  process.exitCode = 2;
}
