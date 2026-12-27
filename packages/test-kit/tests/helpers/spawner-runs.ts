import { PROCESS_GRACE, runBoundedProcess, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * A command no program runs.
 */
export const COMMAND = ChildProcess.make('tool', ['--flag', 'value'], {
  forceKillAfter: PROCESS_GRACE,
  stdin: 'ignore',
});

/**
 * The deadline a bounded run gets.
 */
export const DEADLINE = Duration.seconds(5);

/**
 * A bounded run of the command under the spawner.
 */
export const boundedRun = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return runBoundedProcess(COMMAND, DEADLINE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * A run of the command under the spawner, to its end.
 */
export const plainRun = (command: ChildProcess.Command, spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return runProcess(command).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * The failure of a bounded run under the spawner, which a test advances the test clock past the deadline for.
 */
export const failedRun = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return boundedRun(spawner).pipe(Effect.flip);
};
