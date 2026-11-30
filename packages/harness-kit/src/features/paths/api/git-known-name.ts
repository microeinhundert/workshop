import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Path, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';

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
  const exists = yield* fileSystem.exists(folder).pipe(Effect.orElseSucceed(Function.constFalse));
  const parent = path.dirname(folder);

  if (exists || parent === folder) {
    return folder;
  }

  return yield* nearestFolder(parent);
});

/**
 * Whether git, run in the given folder with the given arguments, prints anything and succeeds.
 */
const gitFinds = (folder: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make('git', ['-C', folder, ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(LOOKUP_TIMEOUT),
    Effect.map((run) => {
      return run.exitCode === ChildProcessSpawner.ExitCode(0) && String.isNonEmpty(String.trim(run.stdout));
    }),
    Effect.orElseSucceed(Function.constFalse),
  );
};

/**
 * Whether the repository that holds a file's folder knows a file of the same name anywhere: tracked, untracked and not
 * ignored, or in the history of any branch. A file moved or restored keeps its name, so a known name marks a file
 * that is not new. Outside a repository nothing is known.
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
