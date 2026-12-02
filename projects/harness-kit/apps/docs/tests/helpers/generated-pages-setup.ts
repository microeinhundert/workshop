import { NodeServices } from '@effect/platform-node';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PagesNotGenerated } from '#tests/helpers/generated-pages-failures.ts';

/**
 * Makes this package's directory the test run's working directory, which the suites' workers start in: the suites and
 * the page generator read `content/`, `examples/` and `dist/` relative to it, so a run started elsewhere
 * (`vp test --root apps/docs` from the repository root) reads the same files as `npm test` here.
 */
const enterPackageDirectory = Effect.gen(function* () {
  const path = yield* Path.Path;

  const packageDirectory = path.resolve(import.meta.dirname, '..', '..');

  yield* Effect.sync(() => {
    process.chdir(packageDirectory);
  });
});

/**
 * Runs the page generator the build runs first (`src/app/cli.ts`) in Node, which writes the reference and the kit's own
 * docs into `content/docs/`; its report goes to the test run's standard error.
 */
const generatePages = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const exitCode = yield* childProcessSpawner.exitCode(
    ChildProcess.make('node', ['src/app/cli.ts'], {
      forceKillAfter: Duration.seconds(2),
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* PagesNotGenerated.make({
      message: `node src/app/cli.ts, which writes the generated pages of content/docs/, ended with exit code ${exitCode}; its error is above.`,
    });
  }

  return exitCode;
});

/**
 * Enters this package's directory, then writes the pages the build generates from harness-kit (the reference and the
 * kit's own docs) into `content/docs/` before any suite runs, as `npm run build` does before `react-router build`: the
 * suites read the content as the build does, and a test run that follows no build in this checkout (a cached build
 * restores `dist/` alone) still finds them. It needs harness-kit's `reference.json`, which the root `prepare` script
 * builds on `npm ci`; without it the run stops with what builds it. The generator runs in its own Node, since Vitest's
 * module runner cannot resolve the kit's bundle (`import.meta.resolve`).
 */
export const setup = () => {
  return Effect.runPromise(enterPackageDirectory.pipe(Effect.andThen(generatePages), Effect.asVoid, Effect.provide(NodeServices.layer)));
};
