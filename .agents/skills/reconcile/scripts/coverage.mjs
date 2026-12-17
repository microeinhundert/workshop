// Runs `test:coverage` in every workspace whose source or tests differ from the target (committed or not), one after
// another, since two coverage runs side by side can be killed for memory. Writes each log to the given folder and
// prints each workspace's exit code and its line of totals. It takes minutes: start it in the background.
//
// Usage: node coverage.mjs <target> <log folder>
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { git, lines, root, workspacesInTree } from './git-lib.mjs';

const [target, logs] = process.argv.slice(2);
if (!target || !logs) {
  console.error('usage: node coverage.mjs <target> <log folder>');
  process.exit(2);
}
const top = root();
mkdirSync(logs, { recursive: true });

const changed = new Set([...lines(git(['diff', '--name-only', `${target}...HEAD`], '')), ...lines(git(['diff', '--name-only', 'HEAD'], ''))]);
const workspaces = workspacesInTree(top).filter((workspace) => {
  return [...changed].some((path) => path.startsWith(`${workspace.folder}/src/`) || path.startsWith(`${workspace.folder}/tests/`));
});

let failures = 0;
for (const workspace of workspaces) {
  const scripts = JSON.parse(readFileSync(join(top, workspace.folder, 'package.json'), 'utf8')).scripts ?? {};
  if (!scripts['test:coverage']) {
    console.log(`skip    ${workspace.folder} (no test:coverage script)`);
    continue;
  }
  const run = spawnSync('npm', ['run', '-s', 'test:coverage'], { cwd: join(top, workspace.folder), encoding: 'utf8', maxBuffer: 1 << 30 });
  const output = `${run.stdout}${run.stderr}`.replace(/\u001b\[[0-9;]*m/g, '');
  const log = join(logs, `${workspace.folder.replaceAll('/', '__')}.log`);
  writeFileSync(log, output);
  const totals = output.match(/^All files\s*\|.*$/m);
  failures += run.status === 0 ? 0 : 1;
  console.log(`${run.status === 0 ? 'pass' : 'FAIL'}    ${workspace.folder}  ${totals ? totals[0].replace(/\s+/g, ' ') : ''}  (log: ${log})`);
}
console.log(`\n${workspaces.length} workspaces, ${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);
