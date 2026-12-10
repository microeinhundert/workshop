import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { BuildFailed } from '#tooling/pack/build-failures.ts';
import { isLocked, underBuildLock } from '#tooling/pack/build-lock.ts';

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
 * Runs the package's `build` script (`npm run -s build`) in the package at `packageRoot`.
 */
const build = Effect.fn('build')(function* (packageRoot: string) {
  const ended = yield* runProcess(
    ChildProcess.make('npm', ['run', '-s', 'build'], {
      cwd: packageRoot,
      forceKillAfter: WRITE_GRACE,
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
});

/**
 * Runs the package's `build` script (`npm run -s build`) in the package at `packageRoot` unless the file `output`
 * (relative to the root) exists, and tells whether it built. The build's output is collected, not written, so that it
 * does not bury the result of the lint or type check that asked for it; a failure carries that output.
 *
 * Runs that start together build once: a run that finds the output missing, or a build running (the output of a build
 * may be there half written), takes the lock (`build-lock.ts`), checks again, and builds nothing where the run before
 * it built.
 */
export const buildIfMissing = Effect.fn('buildIfMissing')(function* (packageRoot: string, output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const outputPath = path.join(packageRoot, output);

  if ((yield* fileSystem.exists(outputPath)) && !(yield* isLocked(packageRoot))) {
    return false;
  }

  return yield* underBuildLock(packageRoot, (reclaimed) => {
    return Effect.gen(function* () {
      // The output a run that was killed left is not a finished build.
      if (!reclaimed && (yield* fileSystem.exists(outputPath))) {
        return false;
      }

      yield* build(packageRoot);

      return true;
    });
  });
});
