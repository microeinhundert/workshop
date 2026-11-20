import { Effect, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Runs a tool to its end and returns its exit code with everything it printed. Fails only when the tool cannot be
 * run at all; what a non-zero exit code means is the caller's to decide.
 */
export const runTool = Effect.fn('runTool')(
  function* (tool: string, command: ChildProcess.Command) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.all));
    const exitCode = yield* handle.exitCode;

    return { exitCode, output, tool };
  },
  Effect.scoped,
  (effect, tool) => {
    return Effect.mapError(effect, (cause) => {
      return ToolFailed.make({ message: `Could not run ${tool}: ${cause.message}`, output: '' });
    });
  },
);

/**
 * The outcome of a tool that ran to its end.
 */
export type ToolRun = Effect.Success<ReturnType<typeof runTool>>;

/**
 * Fails with the tool's output when it exited with an error.
 */
export const requireSuccess = (run: ToolRun) => {
  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Effect.fail(ToolFailed.make({ message: `${run.tool} failed with exit code ${run.exitCode}.`, output: run.output }));
  }

  return Effect.succeed(run);
};
