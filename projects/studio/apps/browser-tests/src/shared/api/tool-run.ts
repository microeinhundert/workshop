import { type ProcessUnfinished, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Match, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The deadline of a tool that reads and answers at once (`git`, `ps`, a Playwright dry run): none of them takes a minute
 * unless it hangs.
 */
export const QUICK_TOOL = Duration.minutes(1);

/**
 * The deadline of a tool that talks to GitHub (`gh`), which may upload a recording of several megabytes.
 */
export const REMOTE_TOOL = Duration.minutes(5);

/**
 * The outcome of a tool that ran to its end.
 */
export interface ToolRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly output: string;
  readonly stdout: string;
  readonly tool: string;
}

/**
 * The failure of a tool: what happened, and what the tool printed.
 */
const failed = (message: string, output = '') => {
  return ToolFailed.make({
    message,
    output,
  });
};

/**
 * The failure of a tool that did not run to an exit code: what the tool was, why, and what it printed when a signal
 * stopped it.
 */
const unfinished = (tool: string) => {
  return (error: ProcessUnfinished) => {
    return Match.value(error.reason).pipe(
      Match.tag('ProcessNotStarted', ({ message }) => {
        return failed(`Could not run ${tool}: ${message}`);
      }),
      Match.tag('ProcessLost', ({ message }) => {
        return failed(`${tool} was lost before it finished: ${message}`);
      }),
      Match.tag('ProcessSignalled', ({ signal, stderr, stdout }) => {
        return failed(`${tool} was stopped by ${signal} before it finished`, String.concat(stdout, stderr));
      }),
      Match.tag('ProcessTimedOut', ({ after }) => {
        return failed(`${tool} had not finished after ${Duration.format(after)} and was stopped`);
      }),
      Match.exhaustive,
    );
  };
};

/**
 * Runs a tool to its end within a deadline and returns its exit code, its standard output on its own (what a caller
 * decodes) and everything it printed (what a failure shows). The deadline is the caller's to give ({@link QUICK_TOOL}, `Duration.infinity` for
 * a tool whose length is unbounded by nature, with the reason at the call). Fails when the tool cannot be run at all, was
 * lost, has not ended by its deadline, and when a signal stopped it, with what it printed; what a non-zero exit code means
 * is the caller's to decide.
 */
export const runTool = Effect.fn('runTool')(function* (tool: string, command: ChildProcess.Command, deadline: Duration.Duration) {
  const { exitCode, stderr, stdout } = yield* runBoundedProcess(command, deadline).pipe(Effect.mapError(unfinished(tool)));

  return {
    exitCode,
    output: String.concat(stdout, stderr),
    stdout,
    tool,
  };
});

/**
 * Fails with the tool's output when it exited with an error.
 */
export const checkSuccess = (run: ToolRun) => {
  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Effect.fail(
      ToolFailed.make({
        message: `${run.tool} failed with exit code ${run.exitCode}.`,
        output: run.output,
      }),
    );
  }

  return Effect.succeed(run);
};
