import { type ProcessRun, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * The process spawner the commands run on.
 */
export type Spawner = ChildProcessSpawner.ChildProcessSpawner['Service'];

/**
 * A command line, its options and how long it may take.
 */
export interface BoundedCommand {
  readonly line: readonly [string, ...string[]];
  readonly options: ChildProcess.CommandOptions;
  readonly timeout: Duration.Duration;
}

/**
 * Runs a command to its end, whatever code it exits with; it reads nothing from standard input, and gets time to end by
 * itself once it is stopped.
 */
export const runBoundedCommand = (spawner: Spawner, { line, options, timeout }: BoundedCommand) => {
  return runBoundedProcess(
    ChildProcess.make(Array.headNonEmpty(line), Array.tailNonEmpty(line), {
      ...options,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    timeout,
  ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * What a command that exited with another code than 0 says: its line, the code and what it printed.
 */
export const exitedWords = (line: readonly string[], run: ProcessRun) => {
  const printed = String.trim(run.stderr) || String.trim(run.stdout);

  return `\`${Array.join(line, ' ')}\` exited with ${run.exitCode}: ${printed || 'it printed nothing'}`;
};
