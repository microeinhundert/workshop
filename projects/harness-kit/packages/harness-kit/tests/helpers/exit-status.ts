import { Effect } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

/**
 * The exit status of a stand-in process that exits with the code `exitCode` gives, or fails as it does: the
 * `exitStatus` of a hand-built `ChildProcessSpawner.makeHandle`, which reports a normal exit, never a signal.
 */
export const exitStatusOf = <Failure>(exitCode: Effect.Effect<ChildProcessSpawner.ExitCode, Failure>) => {
  return Effect.map(exitCode, (code): ChildProcessSpawner.ExitStatus => {
    return {
      _tag: 'Exited',
      code,
    };
  });
};
