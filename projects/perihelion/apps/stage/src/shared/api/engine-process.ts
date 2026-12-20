import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineRunFailed, EngineRunSignalled } from '#src/shared/model/stage-failures.ts';

/**
 * Runs an engine program in the terminal, its output passed through, to its end. Fails with `EngineRunFailed`, which
 * carries the program's exit code, where it does not end with 0, and with `EngineRunSignalled`, naming the signal,
 * where a signal ends it; stopping the command stops the program. Answers the program's process id, which names the
 * result file of an agent-mode run.
 */
export const runEngine = Effect.fn('runEngine')(function* (run: EngineRun) {
  const { exitCode, pid } = yield* runProcess(
    ChildProcess.make(run.command, run.args, {
      cwd: run.cwd,
      env: run.environment,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'inherit',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.catchTag('ProcessSignalled', ({ signal }) => {
      return EngineRunSignalled.make({
        message: `${run.title} was ended by ${signal}.`,
        signal,
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* EngineRunFailed.make({
      exitCode,
      message: `${run.title} ended with exit code ${exitCode}`,
    });
  }

  return pid;
});
