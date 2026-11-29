import { Duration, Effect, Stream, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/shared/model/tool-failed.ts';

/**
 * How long a tool gets to stop when its run is interrupted before it is killed.
 */
export const TOOL_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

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
 * everything it printed (what a failure shows). Fails only when the tool cannot be run at all; what a non-zero exit
 * code means is the caller's to decide.
 */
export const runTool = Effect.fn('runTool')(
  function* (tool: string, command: ChildProcess.Command) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const handle = yield* childProcessSpawner.spawn(command);

    const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
      concurrency: 2,
    });

    const exitCode = yield* handle.exitCode;

    return {
      exitCode,
      output: String.concat(stdout, stderr),
      stdout,
      tool,
    };
  },
  Effect.scoped,
  (effect, tool) => {
    return Effect.mapError(effect, (cause) => {
      return ToolFailed.make({
        message: `Could not run ${tool}: ${cause.message}`,
        output: '',
      });
    });
  },
);

/**
 * Fails with the tool's output when it exited with an error.
 */
export const requireSuccess = (run: ToolRun) => {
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
