import { runTool, type ToolRun, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { CliError } from 'effect/cli';
import { ChildProcess } from 'effect/process';

import { UploadRefused } from '#src/features/upload/model/upload-failures.ts';

/**
 * The checks of the page, by the scripts of its manifest.
 */
const CHECKS = ['fmt:check', 'lint', 'typecheck', 'test'];

/**
 * How long a script may take. The stories take the longest, and longer while other work runs on the same machine.
 */
const SCRIPT_DEADLINE = Duration.minutes(10);

/**
 * Runs a script of the page to its end. `vp run` answers one that nothing has changed for from its cache.
 */
const ranScript = Effect.fnUntraced(function* (page: string, script: string) {
  const run: ToolRun = yield* runTool(
    `The script ${script} of the page`,
    ChildProcess.make('npx', ['--no-install', 'vp', 'run', script], {
      cwd: page,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    SCRIPT_DEADLINE,
  ).pipe(
    Effect.mapError((cause) => {
      return UploadRefused.make({
        cause,
        message: cause[CliError.userMessage],
      });
    }),
  );

  if (run.exitCode !== 0) {
    return yield* UploadRefused.make({
      message: `The script ${script} of the page failed, so nothing is uploaded. It said:\n${run.output}`,
    });
  }

  return run;
});

/**
 * Runs every check of the page side by side, then builds it, and gives the folder of the build.
 */
export const builtPage = Effect.fn('builtPage')(function* (page: string) {
  const path = yield* Path.Path;

  yield* Effect.forEach(
    CHECKS,
    (script) => {
      return ranScript(page, script);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  yield* ranScript(page, 'build');

  return path.join(page, 'dist');
});
