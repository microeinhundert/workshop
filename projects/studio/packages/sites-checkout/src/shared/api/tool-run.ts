import { checkSuccess, runTool as runBoundedTool, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect } from 'effect';
import { ChildProcess } from 'effect/process';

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
 * Runs a tool in a directory to its end within its deadline and returns its standard output; fails with `ToolFailed`,
 * naming the tool, its first argument and the directory: with everything it printed when it exits with an error or is
 * stopped by a signal, and with the reason when it cannot be run at all, was lost or has not ended by its deadline. A
 * tool may write (`npm` writes the lockfile), so its stop gets {@link WRITE_GRACE}.
 */
export const runTool = ({ args, cwd, deadline, tool }: ToolInvocation) => {
  const command = ChildProcess.make(tool, args, {
    cwd,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  return runBoundedTool(`${Array.join([tool, ...Array.take(args, 1)], ' ')} in ${cwd}`, command, deadline).pipe(
    Effect.flatMap(checkSuccess),
    Effect.map((run) => {
      return run.stdout;
    }),
  );
};
