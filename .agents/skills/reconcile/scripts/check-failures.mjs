// Reads the log of a root `npm run check` and lists what failed, by workspace folder: the failed tasks, the files
// each failed format check named (as paths from the repository root, ready for one `npx vp fmt` from the root), and
// whether the check passed.
//
// Usage: node check-failures.mjs <check.log>             summary
//        node check-failures.mjs <check.log> --fmt-list  only the files to format, one per line
import { readFileSync } from 'node:fs';

import { root, workspacesInTree } from './git-lib.mjs';

const [logPath, mode] = process.argv.slice(2);
if (!logPath) {
  console.error('usage: node check-failures.mjs <check.log> [--fmt-list]');
  process.exit(2);
}
// Turbo colours its output when it thinks it writes to a terminal.
const log = readFileSync(logPath, 'utf8').replace(/\u001b\[[0-9;]*m/g, '');
const folders = new Map(workspacesInTree(root()).map((workspace) => [workspace.name, workspace.folder]));
const folderOf = (name) => folders.get(name) ?? `(unknown workspace ${name})`;

const unformatted = [];
for (const match of log.matchAll(/^(\S+?):fmt:check: (\S+) \(\d+ms\)$/gm)) {
  unformatted.push(`${folderOf(match[1])}/${match[2]}`);
}
if (mode === '--fmt-list') {
  console.log(unformatted.join('\n'));
  process.exit(0);
}

const failedLine = log.match(/^Failed:\s+(.*)$/m);
const failed = failedLine
  ? failedLine[1]
      .split(',')
      .map((task) => task.trim())
      .filter(Boolean)
  : [];
const tasks = log.match(/^\s*Tasks:\s+(.*)$/m);
const boundaries = log.match(/^Checked \d+ files in \d+ packages, .*$/m);
console.log(`tasks: ${tasks ? tasks[1] : 'no summary (the run did not finish?)'}`);
console.log(`boundaries: ${boundaries ? boundaries[0] : 'no result'}`);
for (const task of failed) {
  const [name, script] = task.split('#');
  console.log(`failed  ${script.padEnd(14)} ${folderOf(name)}`);
}
if (unformatted.length > 0) {
  console.log(`\n${unformatted.length} files to format (--fmt-list prints them alone):`);
  console.log(unformatted.map((file) => `  ${file}`).join('\n'));
}
