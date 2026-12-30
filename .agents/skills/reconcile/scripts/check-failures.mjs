import { readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

import { argumentsOr, print } from './script-lib.mjs';

/**
 * What a format check wrote: its heading, which names the package, and the lines up to the next heading.
 */
const FORMAT_CHECK = /^── \[(?<name>[^#\]]+)#fmt:check\] ──$(?<written>[\s\S]*?)(?=^── \[|^---$|(?![\s\S]))/gmu;

/**
 * The line that starts a task, which names its folder.
 */
const STARTED_TASK = /^\[(?<name>[^#\]]+)#[^\]]+\] ~\/(?<folder>[^$\s]+)\$ /gmu;

/**
 * A file a failed format check names, by its path inside the package.
 */
const UNFORMATTED_FILE = /^(?<file>\S+) \(\d+ms\)$/gmu;

/**
 * A failed task in the runner's details of its last run, which the root check ends with; the root's own have no folder.
 */
const FAILED_TASK = /^\s*\[\d+\] \S+#(?<script>\S+): (?:~\/(?<folder>[^$\s]+))?\$ .*✗ \(exit code: \d+\)/gmu;

/**
 * The runner's line of totals.
 */
const TOTALS = /^vp run: (?<totals>.*?)\.?(?: \(Run .*)?$/mu;

/**
 * How wide the column of a failed task's script is.
 */
const SCRIPT_WIDTH = 18;

/**
 * The files the failed format checks named, as paths from the repository root.
 */
const unformattedOf = (log) => {
  const folders = new Map(
    [...log.matchAll(STARTED_TASK)].map(({ groups }) => {
      return [groups.name, groups.folder];
    }),
  );

  return [...log.matchAll(FORMAT_CHECK)].flatMap(({ groups }) => {
    return [...groups.written.matchAll(UNFORMATTED_FILE)].map((match) => {
      return `${folders.get(groups.name) ?? `(unknown workspace ${groups.name})`}/${match.groups.file}`;
    });
  });
};

/**
 * Prints the summary: the totals, each failed task by folder and the files to format.
 */
const printSummary = (log, unformatted) => {
  const totals = TOTALS.exec(log);

  const failed = [...log.matchAll(FAILED_TASK)].map(({ groups }) => {
    return `failed  ${groups.script.padEnd(SCRIPT_WIDTH)} ${groups.folder ?? '(the root)'}`;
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

  print(`tasks: ${totals === null ? 'no summary (the run did not finish?)' : totals.groups.totals}`, ...failed, ...formatting);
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
  const unformatted = unformattedOf(log);

  if (args.includes('--fmt-list')) {
    print(unformatted.join('\n'));

    return;
  }

  printSummary(log, unformatted);
};

main();
