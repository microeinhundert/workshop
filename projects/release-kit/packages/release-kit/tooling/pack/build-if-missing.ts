import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { BuildFailed } from '#tooling/pack/build-failures.ts';

/**
 * How long the build may take to stop once interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * What a build wrote to standard output and standard error, each trimmed, on lines of their own.
 */
const written = ({ stderr, stdout }: { readonly stderr: string; readonly stdout: string }) => {
  const texts = Array.filterMap([stdout, stderr], (text) => {
    const trimmed = String.trim(text);

    if (String.isEmpty(trimmed)) {
      return Result.failVoid;
    }

    return Result.succeed(trimmed);
  });

  return Array.join(texts, '\n');
};

/**
 * Runs the package's `build` script (`npm run -s build`) in the package at `packageRoot` unless the file `output`
 * (relative to the root) exists, and tells whether it built. The build's output is collected, not written, so that it
 * does not bury the result of the lint or type check that asked for it; a failure carries that output.
 */
export const buildIfMissing = Effect.fn('buildIfMissing')(function* (packageRoot: string, output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (yield* fileSystem.exists(path.join(packageRoot, output))) {
    return false;
  }

  const ended = yield* runProcess(
    ChildProcess.make('npm', ['run', '-s', 'build'], {
      cwd: packageRoot,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return BuildFailed.make({
        message: `the build of ${packageRoot} could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* BuildFailed.make({
      message: `the build of ${packageRoot} exited ${ended.exitCode} and wrote: ${written(ended)}`,
    });
  }

  return true;
});
