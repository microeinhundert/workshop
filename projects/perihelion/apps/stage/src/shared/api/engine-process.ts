import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineRunFailed } from '#src/shared/model/stage-failures.ts';

/**
 * Runs an engine program in the terminal, its output passed through, to its end. Fails with `EngineRunFailed`, which
 * carries the program's exit code, where it does not end with 0; stopping the command stops the program.
 */
export const runEngine = Effect.fn('runEngine')(function* (run: EngineRun) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const exitCode = yield* childProcessSpawner.exitCode(
    ChildProcess.make(run.command, run.args, {
      cwd: run.cwd,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'inherit',
      stdout: 'inherit',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* EngineRunFailed.make({
      exitCode,
      message: `${run.title} ended with exit code ${exitCode}`,
    });
  }
});
