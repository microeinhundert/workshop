import { readdir, readFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const withoutFences = (source) => source.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1\s*$/gm, '');

function headings(source) {
  const counts = new Map();
  return new Set([...source.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)].map(([, title]) => {
    const slug = title.toLowerCase().replace(/[^\p{L}\p{N}_\-\s]/gu, '').replace(/\s/g, '-');
    const count = counts.get(slug) ?? 0;
    counts.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  }));
}

/** Every packaged guide must be reachable from SKILL.md, with valid local section links. */
export async function validateReferenceGraph(directory) {
  const root = resolve(directory);
  const documents = new Map();
  async function collect(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = resolve(folder, entry.name);
      if (entry.isDirectory()) await collect(path);
      else if (entry.name.endsWith('.md')) documents.set(path, withoutFences(await readFile(path, 'utf8')));
    }
  }
  await collect(root);
  const errors = [];
  const edges = new Map();
  for (const [file, source] of documents) {
    const targets = [];
    for (const [, destination] of source.matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(destination)) continue;
      const [path, anchor] = decodeURIComponent(destination).split('#');
      const target = path ? resolve(dirname(file), path) : file;
      const label = `${relative(root, file)} -> ${destination}`;
      if (target !== root && !target.startsWith(root + sep)) errors.push(`${label}: outside skill`);
      else if (!documents.has(target)) errors.push(`${label}: missing document`);
      else {
        targets.push(target);
        if (anchor && !headings(documents.get(target)).has(anchor)) errors.push(`${label}: missing section`);
      }
    }
    edges.set(file, targets);
  }
  const entrypoint = resolve(root, 'SKILL.md');
  const visited = new Set();
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    for (const target of edges.get(file) ?? []) visit(target);
  }
  if (!documents.has(entrypoint)) errors.push('Missing SKILL.md');
  else visit(entrypoint);
  for (const file of documents.keys()) {
    if (!visited.has(file)) errors.push(`${relative(root, file)}: unreachable from SKILL.md`);
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = await validateReferenceGraph(process.argv[2]);
  if (errors.length) {
    process.stderr.write(errors.join('\n') + '\n');
    process.exitCode = 1;
  } else process.stdout.write('Skill reference graph is valid\n');
}
