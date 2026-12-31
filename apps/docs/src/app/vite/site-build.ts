import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Console, Effect, Option } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { generatePages } from '#src/app/vite/generated-pages-setup.ts';
import { SiteBuildFailed } from '#src/app/vite/site-build-failures.ts';
import { docsBasePath } from '#src/app/vite/site-location.ts';
import { siteProblem } from '#src/shared/lib/site-problem.ts';

/**
 * Runs the docs app's own build (`npm run build`) in its folder, its output going to the terminal. Fails with
 * {@link SiteBuildFailed} when it ends with another exit code than 0 or a signal ends it.
 */
const buildSite = Effect.fn('buildSite')(function* (directory: string) {
  const { exitCode } = yield* runProcess(
    ChildProcess.make('npm', ['run', 'build'], {
      cwd: directory,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.catchTag('ProcessSignalled', ({ signal }) => {
      return SiteBuildFailed.make({
        message: `\`npm run build\` in ${directory} was ended by ${signal}.`,
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* SiteBuildFailed.make({
      message: `\`npm run build\` in ${directory} ended with exit code ${exitCode}; its error is above.`,
    });
  }
});

/**
 * The `pretest` step of the docs app at the given folder: builds the site when it is missing or built
 * from other files than the current ones or for another base path (`siteProblem`), so that no suite
 * of the built site stops on an old one after a page was edited, and leaves a current one alone. It
 * writes the generated pages first, as the test run does before its suites (`generatePages`): the
 * site is built from them too, and what they are generated from lies outside the app.
 */
export const buildSiteIfStale = Effect.fn('buildSiteIfStale')(function* (directory: string) {
  const basePath = yield* docsBasePath;

  yield* generatePages(directory);

  const problem = yield* siteProblem(directory, basePath);

  if (Option.isNone(problem)) {
    return;
  }

  yield* Console.log(`Building the site before the tests, which read it: ${problem.value}.`);
  yield* buildSite(directory);
});
