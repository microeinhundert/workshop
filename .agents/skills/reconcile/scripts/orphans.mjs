// Lists what the source added that lost its consumers in the merge: each export of a code file the source added, or
// added to a file it changed, that code used at the source tip in files the working tree no longer holds. Run it
// during the merge, after the areas the target removed are gone. Such an export merged cleanly, so no conflict shows
// it: a shared helper extracted for a deleted app, a check of a deleted feature.
//
// "orphan" means no code uses it any more. "review" means some code still names it: read those files, since a
// different symbol of the same name (a local helper in another package) counts too.
//
// Usage: node orphans.mjs <base> <source>     (base: the merge base the survey printed)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { git, lines, root } from './git-lib.mjs';

const [base, source] = process.argv.slice(2);
if (!base || !source) {
  console.error('usage: node orphans.mjs <base> <source>');
  process.exit(2);
}
const top = root();
process.chdir(top);

const CODE = /\.(m?[jt]sx?)$/;
const isTest = (path) => /(^|\/)tests?\//.test(path) || /\.test\.[mc]?[jt]sx?$/.test(path);
const EXPORT = /export\s+(?:declare\s+)?(?:const|let|var|async\s+function\*?|function\*?|class|abstract\s+class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g;
const RE_EXPORT = /^\s*export\s+(?:type\s+)?\{[^}]*\}\s+from\s/;

const exportsOf = (text) => new Set([...(text ?? '').matchAll(EXPORT)].map((match) => match[1]));

// The code files outside tests that import an export, at a ref or (ref null) in the working tree. Only an import
// line counts, so a local symbol of the same name elsewhere and the word in prose do not.
const consumers = (name, definedIn, ref) => {
  const args = ['grep', '-n', '-I', '-w', '-e', name];
  const scope = ['--', '*.ts', '*.tsx', '*.mts', '*.js', '*.mjs'];
  const importing = new RegExp(`^\\s*import\\s[^;]*\\b${name}\\b`);
  const files = new Set();
  for (const hit of lines(git(ref ? [...args, ref, ...scope] : [...args, ...scope], ''))) {
    const rest = ref ? hit.slice(ref.length + 1) : hit;
    const [file, , ...text] = rest.split(':');
    if (file !== definedIn && !isTest(file) && importing.test(text.join(':'))) {
      files.add(file);
    }
  }
  return files;
};

const changes = lines(git(['diff', '--name-status', '--no-renames', base, source])).map((line) => line.split('\t'));
const candidates = [];
for (const [status, path] of changes) {
  if (!CODE.test(path) || isTest(path) || !existsSync(join(top, path))) {
    continue;
  }
  const now = exportsOf(readFileSync(join(top, path), 'utf8'));
  const before = status === 'A' ? new Set() : exportsOf(git(['show', `${base}:${path}`], ''));
  for (const name of now) {
    if (!before.has(name)) {
      candidates.push({ name, path });
    }
  }
}

let found = 0;
for (const { name, path } of candidates) {
  const lost = [...consumers(name, path, source)].filter((file) => !existsSync(join(top, file)));
  if (lost.length === 0) {
    continue;
  }
  found += 1;
  const left = [...consumers(name, path, null)];
  console.log(`${left.length === 0 ? 'orphan' : 'review'}  ${name}  (${path})`);
  console.log(`        lost ${lost.length} consumers, e.g. ${lost.slice(0, 2).join(', ')}`);
  if (left.length > 0) {
    console.log(`        still named in ${left.slice(0, 4).join(', ')}${left.length > 4 ? ', …' : ''}`);
  }
}
console.log(`\n${found} of ${candidates.length} exports the source added lost consumers. Done when each orphan is dropped (with its tests, its entry re-export, its docs and its manifest dependency) and each review is read and settled.`);
