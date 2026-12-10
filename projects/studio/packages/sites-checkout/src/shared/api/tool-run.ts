import { type ProcessUnfinished, runBoundedProcess, unfinishedReport, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { type Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PreparationFailed } from '#src/shared/model/preparation-failures.ts';

/**
 * A tool's command line, the directory it runs in and how long it may take.
 */
interface ToolInvocation {
  readonly args: readonly string[];
  readonly cwd: string;
  readonly deadline: Duration.Duration;
  readonly tool: string;
}

/**
 * The failure of a tool that did not run to an exit code: with what it printed when a signal stopped it.
 */
const unfinished = (tool: string) => {
  return ({ reason }: ProcessUnfinished) => {
    return PreparationFailed.make(unfinishedReport(tool, reason));
  };
};

/**
 * Runs a tool in a directory to its end within its deadline and returns its standard output; fails with everything it
 * printed when it exits with an error or is stopped by a signal, and with the reason when it cannot be run at all, was
 * lost or has not ended by its deadline. A tool may write (`npm` writes the lockfile), so its stop gets
 * {@link WRITE_GRACE}.
 */
export const runTool = Effect.fn('runTool')(function* ({ args, cwd, deadline, tool }: ToolInvocation) {
  const { exitCode, stderr, stdout } = yield* runBoundedProcess(
    ChildProcess.make(tool, args, {
      cwd,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    deadline,
  ).pipe(Effect.mapError(unfinished(tool)));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* PreparationFailed.make({
      message: `${tool} ${args[0] ?? ''} failed with exit code ${exitCode} in ${cwd}.`,
      output: String.concat(stdout, stderr),
    });
  }

  return stdout;
});
