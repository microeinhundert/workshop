import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * How long a tool gets to stop when its run is interrupted before it is killed.
 */
export const TOOL_SHUTDOWN_GRACE = Duration.seconds(5);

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
 * Runs a tool to its end and returns its exit code, its standard output on its own (what a caller decodes) and
 * everything it printed (what a failure shows). Fails when the tool cannot be run at all, and when a signal stopped it,
 * with what it printed; what a non-zero exit code means is the caller's to decide.
 */
export const runTool = Effect.fn('runTool')(
  function* (tool: string, command: ChildProcess.Command) {
    const { exitCode, stderr, stdout } = yield* runProcess(command);

    return {
      exitCode,
      output: String.concat(stdout, stderr),
      stdout,
      tool,
    };
  },
  (effect, tool) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(
          ToolFailed.make({
            message: `Could not run ${tool}: ${cause.message}`,
            output: '',
          }),
        );
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(
          ToolFailed.make({
            message: `${tool} was stopped by ${cause.signal} before it finished`,
            output: String.concat(cause.stdout, cause.stderr),
          }),
        );
      },
    });
  },
);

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
