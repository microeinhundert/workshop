// Finds relapses: a local helper the source replaced with a shared import, defined again by code the target added or
// changed since the fork. These are the conventions no lint rule carries, which the root check cannot find (the
// source deleted a file's own `filesFixture` and imported test-kit's `temporaryDirectory`; the target's rebuilt
// package defines its own `filesFixture` again).
//
// Usage: node relapses.mjs <base> <source> <target>
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { git, lines, root } from './git-lib.mjs';

const [base, source, target] = process.argv.slice(2);
if (!base || !source || !target) {
  console.error('usage: node relapses.mjs <base> <source> <target>');
  process.exit(2);
}
const top = root();
process.chdir(top);

const CODE = /\.(m?[jt]sx?)$/;
// A top-level definition: a module's own helper, not a local variable inside a function.
const DEFINITION = /^(?:export\s+)?(?:const|let|(?:async\s+)?function\*?|class)\s+([A-Za-z_$][\w$]*)/gm;
const IMPORT = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'([^']+)'/g;

const definitions = (text) => new Set([...text.matchAll(DEFINITION)].map((match) => match[1]));
const sharedImports = (text) => {
  const names = new Set();
  for (const [, list, from] of text.matchAll(IMPORT)) {
    if (!from.startsWith('#') && !from.startsWith('.')) {
      for (const name of list.split(',')) {
        const bare = name
          .replace(/^\s*type\s+/, '')
          .split(/\s+as\s+/)[0]
          .trim();
        if (bare) {
          names.add(`${bare} from '${from}'`);
        }
      }
    }
  }
  return names;
};

const replacements = [];
for (const line of lines(git(['diff', '--name-status', '--no-renames', '--diff-filter=M', base, source]))) {
  const path = line.split('\t')[1];
  if (!CODE.test(path)) {
    continue;
  }
  const before = git(['show', `${base}:${path}`]);
  const after = git(['show', `${source}:${path}`]);
  const removed = [...definitions(before)].filter((name) => !definitions(after).has(name));
  const gained = [...sharedImports(after)].filter((name) => !sharedImports(before).has(name));
  if (removed.length > 0 && gained.length > 0) {
    replacements.push({ gained, path, removed });
  }
}

const targetFiles = lines(git(['diff', '--name-only', '--diff-filter=AM', base, target])).filter((path) => CODE.test(path) && existsSync(join(top, path)));
let found = 0;
for (const { gained, path, removed } of replacements) {
  for (const name of removed) {
    const pattern = new RegExp(`^(?:export\\s+)?(?:const|let|(?:async\\s+)?function\\*?|class)\\s+${name.replace(/\$/g, '\\$')}\\b`, 'm');
    for (const file of targetFiles) {
      const text = readFileSync(join(top, file), 'utf8');
      const adopted = gained.some((name) => sharedImports(text).has(name));
      if (pattern.test(text) && !adopted) {
        found += 1;
        console.log(`${file} defines ${name}`);
        console.log(`    the source removed it from ${path} and imported ${gained.join(', ')}`);
      }
    }
  }
}
console.log(`\n${replacements.length} local helpers the source replaced with shared imports; ${found} defined again by the target's new code. Done when each is moved onto the shared import or named in the pull request with why it stays.`);
