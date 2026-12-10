import { runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';

/**
 * How long an npm command run while versioning may take before it is stopped.
 */
const SCRIPT_TIMEOUT = Duration.minutes(5);

/**
 * How long a stopped npm command has to end before it is killed.
 */
const SCRIPT_GRACE = Duration.seconds(5);

/**
 * An npm command to run while versioning: its arguments, the folder it runs in, what it is (for a message) and the fix
 * of its failure.
 */
interface NpmCommand {
  readonly args: readonly string[];
  readonly fix: string;
  readonly folder: string;
  readonly what: string;
}

/**
 * Runs an npm command in its folder; one that cannot run or exits non-zero fails, naming what ran and what it wrote to
 * standard error, with the command's fix.
 */
const runNpm = Effect.fn('runNpm')(function* ({ args, fix, folder, what }: NpmCommand) {
  const run = yield* runBoundedProcess(
    ChildProcess.make('npm', args, {
      cwd: folder,
      forceKillAfter: SCRIPT_GRACE,
      stdin: 'ignore',
    }),
    SCRIPT_TIMEOUT,
  ).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make(
        unfinishedWords({
          line: Array.join(['npm', ...args], ' '),
          tool: 'npm',
          within: `${Duration.toMinutes(SCRIPT_TIMEOUT)} minutes`,
        })(error),
      );
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ChangesetsFailed.make({
      fix,
      message: `${what} exited with ${run.exitCode}: ${String.trim(run.stderr)}`,
    });
  }
});

/**
 * Runs a versioned workspace's `version` npm script in its folder, once Changesets has applied its version, so that the
 * workspace can stamp the version into other files; a script that cannot run or exits non-zero fails, naming the
 * workspace and what the script wrote to standard error.
 */
export const runVersionScript = (name: string, folder: string) => {
  return runNpm({
    args: ['run', '--silent', 'version'],
    fix: `Make the \`version\` script of ${name} succeed when run with \`npm run version\` in ${folder}.`,
    folder,
    what: `The \`version\` script of ${name}`,
  });
};

/**
 * The fix of a `package-lock.json` npm cannot refresh.
 */
const LOCKFILE_FIX = 'Make `npm install --package-lock-only` succeed at the root of the repository, then run release-kit again.';

/**
 * Refreshes npm's `package-lock.json` at the repository's root, where there is one, after the versions are applied:
 * Changesets writes each workspace's manifest but not the lockfile, which records every workspace's version, and
 * `npm ci` refuses a lockfile out of step with the manifests. Only the lockfile is written: no install, no scripts.
 */
export const refreshLockfile = Effect.fn('refreshLockfile')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const locked = yield* fileSystem.exists(path.join(root, 'package-lock.json')).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix: LOCKFILE_FIX,
        message: `release-kit could not look for \`package-lock.json\`: ${error.message}.`,
      });
    }),
  );

  if (locked) {
    yield* runNpm({
      args: ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
      fix: LOCKFILE_FIX,
      folder: root,
      what: '`npm install --package-lock-only`',
    });
  }
});
