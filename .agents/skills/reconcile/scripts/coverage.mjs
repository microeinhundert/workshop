import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

import { git, root, workspacesInTree } from './git-lib.mjs';
import { argumentsOr, exitWith, lines, OUTPUT_LIMIT, print } from './script-lib.mjs';

/**
 * The line of totals of a coverage table.
 */
const TOTALS = /^All files\s*\|.*$/mu;

/**
 * The paths that differ from the target: committed on the branch since it left the target, or not committed yet.
 */
const changedPaths = (target) => {
  const committed = lines(git(['diff', '--name-only', `${target}...HEAD`], ''));
  const uncommitted = lines(git(['diff', '--name-only', 'HEAD'], ''));

  return [...new Set([...committed, ...uncommitted])];
};

/**
 * The workspaces whose source or tests differ from the target.
 */
const changedWorkspaces = (target, top) => {
  const changed = changedPaths(target);

  return workspacesInTree(top).filter((workspace) => {
    return changed.some((path) => {
      return path.startsWith(`${workspace.folder}/src/`) || path.startsWith(`${workspace.folder}/tests/`);
    });
  });
};

/**
 * Whether a workspace's manifest has a `test:coverage` script.
 */
const hasCoverageScript = (top, workspace) => {
  const manifest = JSON.parse(readFileSync(join(top, workspace.folder, 'package.json'), 'utf8'));

  return Object.hasOwn(manifest.scripts ?? {}, 'test:coverage');
};

/**
 * The line of totals of a coverage run's output, its spaces collapsed, or an empty text where it printed none.
 */
const totalsOf = (output) => {
  const totals = TOTALS.exec(output);

  if (totals === null) {
    return '';
  }

  return totals.at(0).replaceAll(/\s+/gu, ' ');
};

/**
 * Runs one workspace's `test:coverage`, writes its log into the log folder and prints its result line. Returns
 * whether it passed.
 */
const runCoverage = (top, logs, workspace) => {
  if (!hasCoverageScript(top, workspace)) {
    print(`skip    ${workspace.folder} (no test:coverage script)`);

    return true;
  }

  const run = spawnSync('npm', ['run', '-s', 'test:coverage'], {
    cwd: join(top, workspace.folder),
    encoding: 'utf8',
    maxBuffer: OUTPUT_LIMIT,
  });

  const output = stripVTControlCharacters(`${run.stdout}${run.stderr}`);
  const log = join(logs, `${workspace.folder.replaceAll('/', '__')}.log`);
  const isPassed = run.status === 0;

  writeFileSync(log, output);
  print(`${isPassed ? 'pass' : 'FAIL'}    ${workspace.folder}  ${totalsOf(output)}  (log: ${log})`);

  return isPassed;
};

/**
 * Runs `test:coverage` in every workspace whose source or tests differ from the target (committed or not), one after
 * another, since two coverage runs side by side can be killed for memory. Writes each log to the given folder and
 * prints each workspace's result and its line of totals; exits with 1 when any failed. It takes minutes: start it in
 * the background.
 *
 * Usage: `node coverage.mjs <target> <log folder>`.
 */
const main = () => {
  const args = argumentsOr(2, 'node coverage.mjs <target> <log folder>');

  if (args === null) {
    return;
  }

  const [target, logs] = args;
  const top = root();
  const workspaces = changedWorkspaces(target, top);

  mkdirSync(logs, {
    recursive: true,
  });

  const failures = workspaces.filter((workspace) => {
    return !runCoverage(top, logs, workspace);
  });

  print(`\n${workspaces.length} workspaces, ${failures.length} failed.`);
  exitWith(failures.length === 0 ? 0 : 1);
};

main();
