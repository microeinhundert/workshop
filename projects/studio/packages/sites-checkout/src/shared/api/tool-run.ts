import { type ProcessUnfinished, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, Match, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PreparationFailed, preparationFailed } from '#src/shared/model/preparation-failures.ts';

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
  return (error: ProcessUnfinished) => {
    return Match.value(error.reason).pipe(
      Match.tag('ProcessNotStarted', ({ message }) => {
        return preparationFailed(`Could not run ${tool}: ${message}`);
      }),
      Match.tag('ProcessLost', ({ message }) => {
        return preparationFailed(`${tool} was lost before it finished: ${message}`);
      }),
      Match.tag('ProcessSignalled', ({ signal, stderr, stdout }) => {
        return PreparationFailed.make({
          message: `${tool} was stopped by ${signal} before it finished`,
          output: String.concat(stdout, stderr),
        });
      }),
      Match.tag('ProcessTimedOut', ({ after }) => {
        return preparationFailed(`${tool} had not finished after ${Duration.format(after)} and was stopped`);
      }),
      Match.exhaustive,
    );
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
