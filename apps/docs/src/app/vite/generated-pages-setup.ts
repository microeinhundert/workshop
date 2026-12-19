import { NodeServices } from '@effect/platform-node';
import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PagesNotGenerated } from '#src/app/vite/generated-pages-failures.ts';

/**
 * The part of Vitest's test project the setup reads: the folder of the contribution whose suites run.
 */
interface ContributionProject {
  readonly config: {
    readonly root: string;
  };
}

/**
 * Runs the page generator a contribution's build runs first (`src/app/cli.ts`) in Node, in the contribution's folder,
 * which writes the reference into its `content/docs/`; its report goes to the test run's standard error.
 */
export const generatePages = Effect.fn('generatePages')(function* (directory: string) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const exitCode = yield* childProcessSpawner.exitCode(
    ChildProcess.make('node', ['src/app/cli.ts'], {
      cwd: directory,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* PagesNotGenerated.make({
      message: `node src/app/cli.ts, which writes the generated pages of content/docs/, ended with exit code ${exitCode}; its error is above. If it names a missing or half-written file, another test run of this app may be regenerating \`content/docs/\`, \`dist/\` or \`.react-router/\`: wait for it to end and run this one again.`,
    });
  }

  return exitCode;
});

/**
 * Makes the contribution's folder the test run's working directory, which the suites' workers start in: the suites and
 * the page generator read `content/`, `examples/` and `dist/` relative to it, so a run started elsewhere
 * (`vp test --root <folder>` from the repository root) reads the same files as `npm test` there. Then writes the pages
 * its build generates from the project's code into `content/docs/` before any suite runs, as `npm run build` does
 * before `react-router build`: the suites read the content as the build does, and a test run that follows no build in
 * this checkout (a cached build restores `dist/` alone) still finds them. The generator runs in its own Node, as the
 * build runs it.
 */
export const setup = (project: ContributionProject) => {
  return Effect.runPromise(
    Effect.sync(() => {
      process.chdir(project.config.root);
    }).pipe(Effect.andThen(generatePages(project.config.root)), Effect.asVoid, Effect.provide(NodeServices.layer)),
  );
};
