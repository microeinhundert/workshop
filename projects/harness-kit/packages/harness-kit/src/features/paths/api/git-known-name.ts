import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitLookupFailed } from '#src/features/paths/model/path-failures.ts';
import { SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * How long one git lookup may take; git answers from its index and history, far sooner.
 */
const LOOKUP_TIMEOUT = Duration.seconds(3);

/**
 * The characters a git glob pathspec reads as a pattern.
 */
const GLOB_SYNTAX = /[*?[\]\\]/gu;

/**
 * The nearest folder of a path that exists, from its own folder up.
 */
const nearestFolder = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<string, never, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* existsWhenReadable(fileSystem.exists(folder));
  const parent = path.dirname(folder);

  if (exists || parent === folder) {
    return folder;
  }

  return yield* nearestFolder(parent);
});

/**
 * What git writes when the folder lies in no repository, where it knows no file at all.
 */
const OUTSIDE_REPOSITORY = /not a git repository/u;

/**
 * The failure of a git command, for a reason.
 */
const lookupFailure = (command: string) => {
  return (reason: string) => {
    return Effect.fail(
      GitLookupFailed.make({
        message: `${command} ${reason}`,
      }),
    );
  };
};

/**
 * Runs git in the given folder with the given arguments: a `GitLookupFailed` when git cannot be run or does not answer
 * within {@link LOOKUP_TIMEOUT}.
 */
const runGit = (folder: string, args: readonly string[]) => {
  const lookupFailed = lookupFailure(`git -C ${folder} ${Array.join(args, ' ')}`);

  return runProcess(
    ChildProcess.make('git', ['-C', folder, ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeoutOrElse({
      duration: LOOKUP_TIMEOUT,
      orElse: () => {
        return lookupFailed(`did not answer within ${Duration.format(LOOKUP_TIMEOUT)}`);
      },
    }),
    Effect.catchTags({
      PlatformError: (error) => {
        return lookupFailed(`could not be run: ${error.message}`);
      },
      ProcessSignalled: (error) => {
        return lookupFailed(`was ended by ${error.signal}`);
      },
    }),
  );
};

/**
 * Whether git, run in the given folder with the given arguments, prints anything: false outside a repository, and a
 * `GitLookupFailed` when git cannot be run, does not answer in time or fails inside one.
 */
const gitFinds = Effect.fnUntraced(function* (folder: string, args: readonly string[]) {
  const run = yield* runGit(folder, args);

  if (run.exitCode === ChildProcessSpawner.ExitCode(0)) {
    return pipe(run.stdout, String.trim, String.isNonEmpty);
  }

  if (OUTSIDE_REPOSITORY.test(run.stderr)) {
    return false;
  }

  return yield* GitLookupFailed.make({
    message: `git -C ${folder} ${Array.join(args, ' ')} exited with ${run.exitCode}: ${String.trim(run.stderr)}`,
  });
});

/**
 * Whether the repository that holds a file's folder knows a file of the same name anywhere: tracked, untracked and not
 * ignored, or in the history of any branch. A file moved or restored keeps its name, so a known name marks a file
 * that is not new. Outside a repository nothing is known; fails with `GitLookupFailed` when git cannot tell.
 */
export const knownToGit = Effect.fn('knownToGit')(function* (file: string) {
  const path = yield* Path.Path;
  const folder = yield* nearestFolder(path.dirname(file));
  const pathspec = `:(top,glob)**/${pipe(path.basename(file), String.replaceAll(GLOB_SYNTAX, globalThis.String.raw`\$&`))}`;

  const found = yield* Effect.all([gitFinds(folder, ['ls-files', '--cached', '--others', '--exclude-standard', '--full-name', '--', pathspec]), gitFinds(folder, ['log', '--all', '-1', '--format=%H', '--', pathspec])], {
    concurrency: 'unbounded',
  });

  return Array.some(found, (known) => {
    return known;
  });
});
