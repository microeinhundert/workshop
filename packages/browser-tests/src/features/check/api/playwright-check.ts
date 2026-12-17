import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ChecksFailed } from '#src/features/check/model/check-failures.ts';
import { CHECK_RUN_VARIABLE, type CheckRun, encodeCheckRun } from '#src/features/check/model/check-run.ts';

/**
 * This package's root, relative to this module.
 */
const PACKAGE_ROOT = '../../../..';

/**
 * The Playwright configuration of `check`, in this package's root: it reads the run from {@link CHECK_RUN_VARIABLE}.
 */
const CHECK_CONFIG = 'playwright.config.ts';

/**
 * The command-line entry of the Playwright this package depends on.
 */
const PLAYWRIGHT_CLI = '@playwright/test/cli';

/**
 * The absolute path of a module this package resolves, given as its specifier.
 */
const resolvedPath = Effect.fnUntraced(function* (specifier: string) {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve(specifier)));

  return yield* path.fromFileUrl(url);
});

/**
 * Runs the checks of a run of `check` with Playwright's test runner, in this package's configuration, with its output
 * passed through. `shouldUpdateBaselines` writes the screenshots that differ from their baselines instead of failing on
 * them. Fails with {@link ChecksFailed}, which carries Playwright's exit code, when the run does not pass.
 */
export const runCheck = Effect.fn('runCheck')(function* (run: CheckRun, shouldUpdateBaselines: boolean) {
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* Effect.flatMap(Effect.fromResult(Url.fromString(PACKAGE_ROOT, import.meta.url)), path.fromFileUrl);
  const cli = yield* resolvedPath(PLAYWRIGHT_CLI);
  const json = yield* encodeCheckRun(run);

  const exitCode = yield* childProcessSpawner.exitCode(
    ChildProcess.make('node', [cli, 'test', '--config', path.join(root, CHECK_CONFIG), ...(shouldUpdateBaselines ? ['--update-snapshots=changed'] : [])], {
      cwd: root,
      env: {
        [CHECK_RUN_VARIABLE]: json,
      },
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'inherit',
      stdout: 'inherit',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ChecksFailed.make({
      exitCode,
      message: `Playwright ended the checks with exit code ${exitCode}`,
    });
  }
});
