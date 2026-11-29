import { Duration, Effect, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { PreparationFailed, preparationFailed } from '#src/shared/model/preparation-failed.ts';

/**
 * How long a tool gets to stop when its run is interrupted before it is killed.
 */
const TOOL_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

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
 * exits with an error, and with the reason when it cannot be run at all.
 */
export const runTool = Effect.fn('runTool')(
  function* ({ args, cwd, tool }: ToolInvocation) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const handle = yield* childProcessSpawner.spawn(
      ChildProcess.make(tool, args, {
        cwd,
        forceKillAfter: TOOL_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
      concurrency: 2,
    });

    const exitCode = yield* handle.exitCode;

    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* PreparationFailed.make({
        message: `${tool} ${args[0] ?? ''} failed with exit code ${exitCode} in ${cwd}.`,
        output: String.concat(stdout, stderr),
      });
    }

    return stdout;
  },
  Effect.scoped,
  (effect, { tool }) => {
    return Effect.catchTag(effect, 'PlatformError', (cause) => {
      return Effect.fail(preparationFailed(`Could not run ${tool}: ${cause.message}`));
    });
  },
);
