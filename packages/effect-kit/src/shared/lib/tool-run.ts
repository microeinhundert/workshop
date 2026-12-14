// @node-only: runs a tool as a child process, which only Node can.

import { type Duration, Effect, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { ProcessUnfinished } from '#src/shared/lib/process-failures.ts';
import { runBoundedProcess } from '#src/shared/lib/run-bounded-process.ts';
import { ToolFailed } from '#src/shared/lib/tool-failures.ts';
import { unfinishedReport } from '#src/shared/lib/unfinished-report.ts';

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
 * The failure of a tool that did not run to an exit code: what the tool was, why, and what it printed when a signal
 * stopped it.
 */
const unfinished = (tool: string) => {
  return ({ reason }: ProcessUnfinished) => {
    return ToolFailed.make(unfinishedReport(tool, reason));
  };
};

/**
 * Runs a tool to its end within a deadline and returns its exit code, its standard output on its own (what a caller
 * decodes) and everything it printed (what a failure shows). The deadline is the caller's to give (
 * `Duration.infinity` for a tool whose length is unbounded by nature, with the reason at the call). Fails when the tool
 * cannot be run at all, was lost, has not ended by its deadline, and when a signal stopped it, with what it printed;
 * what a non-zero exit code means is the caller's to decide.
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
