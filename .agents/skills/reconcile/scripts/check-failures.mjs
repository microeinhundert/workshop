import { readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

import { root, workspacesInTree } from './git-lib.mjs';
import { argumentsOr, print } from './script-lib.mjs';

/**
 * A file a failed format check names: the task's package name, then the path inside the package.
 */
const UNFORMATTED_FILE = /^(?<name>\S+?):fmt:check: (?<file>\S+) \(\d+ms\)$/gmu;

/**
 * Turbo's line of the tasks that failed.
 */
const FAILED_TASKS = /^Failed:\s+(?<tasks>.*)$/mu;

/**
 * Turbo's line of totals.
 */
const TASK_TOTALS = /^\s*Tasks:\s+(?<totals>.*)$/mu;

/**
 * The result line of `turbo boundaries`.
 */
const BOUNDARIES = /^Checked \d+ files in \d+ packages, .*$/mu;

/**
 * How wide the column of a failed task's script is.
 */
const SCRIPT_WIDTH = 14;

/**
 * A lookup of each workspace's folder by its package name.
 */
const folderLookup = () => {
  const named = workspacesInTree(root()).filter((workspace) => {
    return workspace.name !== null;
  });

  const folders = new Map(
    named.map((workspace) => {
      return [workspace.name, workspace.folder];
    }),
  );

  return (name) => {
    return folders.get(name) ?? `(unknown workspace ${name})`;
  };
};

/**
 * The files the failed format checks named, as paths from the repository root.
 */
const unformattedOf = (log, folderOf) => {
  return [...log.matchAll(UNFORMATTED_FILE)].map((match) => {
    return `${folderOf(match.groups.name)}/${match.groups.file}`;
  });
};

/**
 * The tasks Turbo's summary lists as failed, as `package#script`.
 */
const failedTasksOf = (log) => {
  const line = FAILED_TASKS.exec(log);

  if (line === null) {
    return [];
  }

  return line.groups.tasks.split(',').flatMap((task) => {
    const name = task.trim();

    if (name === '') {
      return [];
    }

    return [name];
  });
};

/**
 * Prints the summary: the totals, the boundaries result, each failed task by folder and the files to format.
 */
const printSummary = (log, folderOf, unformatted) => {
  const totals = TASK_TOTALS.exec(log);
  const boundaries = BOUNDARIES.exec(log);

  const failed = failedTasksOf(log).map((task) => {
    const [name, script] = task.split('#');

    return `failed  ${script.padEnd(SCRIPT_WIDTH)} ${folderOf(name)}`;
  });

  const formatting =
    unformatted.length === 0
      ? []
      : [
          `\n${unformatted.length} files to format (--fmt-list prints them alone):`,
          ...unformatted.map((file) => {
            return `  ${file}`;
          }),
        ];

  print(`tasks: ${totals === null ? 'no summary (the run did not finish?)' : totals.groups.totals}`, `boundaries: ${boundaries === null ? 'no result' : boundaries.at(0)}`, ...failed, ...formatting);
};

/**
 * Prints the summary of a log, or with `--fmt-list` only the files to format, one per line.
 */
const printReport = (log, isFormatList) => {
  const folderOf = folderLookup();
  const unformatted = unformattedOf(log, folderOf);

  if (isFormatList) {
    print(unformatted.join('\n'));

    return;
  }

  printSummary(log, folderOf, unformatted);
};

/**
 * Reads the log of a root `npm run check` and lists what failed, by workspace folder: the failed tasks, the files
 * each failed format check named (as paths from the repository root, ready for one `npx vp fmt` from the root), and
 * whether the check passed.
 *
 * Usage: `node check-failures.mjs <check.log>` for the summary, `node check-failures.mjs <check.log> --fmt-list` for
 * only the files to format, one per line.
 */
const main = () => {
  const args = argumentsOr(1, 'node check-failures.mjs <check.log> [--fmt-list]');

  if (args === null) {
    return;
  }

  const [logPath] = args;
  const log = stripVTControlCharacters(readFileSync(logPath, 'utf8'));

  printReport(log, args.includes('--fmt-list'));
};

main();
