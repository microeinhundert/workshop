import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ChecksFailed } from '#src/features/check/model/check-failures.ts';
import { CHECK_RUN_VARIABLE, type CheckRun, encodeCheckRun } from '#src/features/check/model/check-run.ts';
import { packageRoot, playwrightCli } from '#src/shared/api/playwright-cli.ts';

/**
 * The Playwright configuration of `check`, in this package's root: it reads the run from {@link CHECK_RUN_VARIABLE}.
 */
const CHECK_CONFIG = 'playwright.config.ts';

/**
 * Runs the checks of a run of `check` with Playwright's test runner, in this package's configuration, with its output
 * passed through. `shouldUpdateBaselines` writes the screenshots that differ from their baselines instead of failing on
 * them. Fails with {@link ChecksFailed}, which carries Playwright's exit code, when the run does not pass, and with
 * `ProcessSignalled`, which names the signal, when one ends Playwright.
 */
export const runCheck = Effect.fn('runCheck')(function* (run: CheckRun, shouldUpdateBaselines: boolean) {
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const cli = yield* playwrightCli;
  const json = yield* encodeCheckRun(run);

  const { exitCode } = yield* runProcess(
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
