import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PreparationFailed, preparationFailed } from '#src/shared/model/preparation-failures.ts';

/**
 * How long a tool gets to stop when its run is interrupted before it is killed.
 */
const TOOL_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * A tool's command line and the directory it runs in.
 */
interface ToolInvocation {
  readonly args: readonly string[];
  readonly cwd: string;
  readonly tool: string;
}

/**
 * Runs a tool in a directory to its end and returns its standard output; fails with everything it printed when it
 * exits with an error or is stopped by a signal, and with the reason when it cannot be run at all.
 */
export const runTool = Effect.fn('runTool')(
  function* ({ args, cwd, tool }: ToolInvocation) {
    const { exitCode, stderr, stdout } = yield* runProcess(
      ChildProcess.make(tool, args, {
        cwd,
        forceKillAfter: TOOL_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* PreparationFailed.make({
        message: `${tool} ${args[0] ?? ''} failed with exit code ${exitCode} in ${cwd}.`,
        output: String.concat(stdout, stderr),
      });
    }

    return stdout;
  },
  (effect, { tool }) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(preparationFailed(`Could not run ${tool}: ${cause.message}`));
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(
          PreparationFailed.make({
            message: `${tool} was stopped by ${cause.signal} before it finished`,
            output: String.concat(cause.stdout, cause.stderr),
          }),
        );
      },
    });
  },
);
