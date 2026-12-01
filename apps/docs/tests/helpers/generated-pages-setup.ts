import { NodeServices } from '@effect/platform-node';
import { Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PagesNotGenerated } from '#tests/helpers/generated-pages-failures.ts';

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
 * Writes the pages the build generates from harness-kit (the reference and the kit's own docs) into `content/docs/`
 * before any suite runs, as `npm run build` does before `react-router build`: the suites read the content as the build
 * does, and a test run that follows no build in this checkout (a cached build restores `dist/` alone) still finds
 * them. It needs harness-kit's `reference.json`, which the root `prepare` script builds on `npm ci`; without it the run
 * stops with what builds it. The generator runs in its own Node, since Vitest's module runner cannot resolve the kit's
 * bundle (`import.meta.resolve`).
 */
export const setup = () => {
  return Effect.runPromise(generatePages.pipe(Effect.asVoid, Effect.provide(NodeServices.layer)));
};
