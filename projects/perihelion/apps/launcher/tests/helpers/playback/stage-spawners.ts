import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { inRealTime } from '@microeinhundert/test-kit';
import { Deferred, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { STATE_WAIT } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * A spawner that starts every command as before, and the id of the program's process, known as soon as it is started:
 * for a Stage that may be ended before it has written its id itself.
 */
export const namingSpawner = Effect.fnUntraced(function* (executable: string) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const started = yield* Deferred.make<ChildProcessSpawner.ProcessId>();

  const spawner = ChildProcessSpawner.make((command) => {
    const spawned = childProcessSpawner.spawn(command);

    if (ChildProcess.isStandardCommand(command) && command.command === executable) {
      return Effect.tap(spawned, ({ pid }) => {
        return Deferred.succeed(started, pid);
      });
    }

    return spawned;
  });

  return {
    pid: Deferred.await(started).pipe(inRealTime('the Stage being started', STATE_WAIT)),
    spawner,
  };
});

/**
 * Runs an effect on a machine without `lsof`: every other command is started as before.
 */
export const withoutListing = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const without = ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && command.command === 'lsof') {
      return childProcessSpawner.spawn(
        ChildProcess.make('no-such-program', [], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );
    }

    return childProcessSpawner.spawn(command);
  });

  return yield* Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, without);
});
