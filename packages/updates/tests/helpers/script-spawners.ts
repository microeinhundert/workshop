import { inRealTime, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Deferred, Effect, Function } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Has the shell scripts of an effect be started by another spawner than
 * every other program, which is made of the one that starts those.
 */
const scriptsBy = (spawnerOf: (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    const scripts = spawnerOf(spawner);

    return ChildProcessSpawner.make((command) => {
      if (ChildProcess.isStandardCommand(command) && command.command === '/bin/sh') {
        return scripts.spawn(command);
      }

      return spawner.spawn(command);
    });
  });
};

/**
 * Runs an effect on a machine on which no shell can be started, once something
 * else has happened: the copy of an app is made, and nothing opens it.
 */
export const withoutScripts = (before: Effect.Effect<void> = Effect.void) => {
  return scriptsBy(
    Function.constant(
      ChildProcessSpawner.make((command) => {
        return Effect.andThen(before, unspawnableSpawner.spawn(command));
      }),
    ),
  );
};

/**
 * What starts each script only once it is let to, what tells that one was asked for, and what lets it.
 */
export const heldScripts = Effect.gen(function* () {
  const asked = yield* Deferred.make<void>();
  const isLet = yield* Deferred.make<void>();

  return {
    asked: Deferred.await(asked).pipe(inRealTime('the script that opens the app')),
    letGo: Deferred.succeed(isLet, undefined),
    withHeldScripts: scriptsBy((spawner) => {
      return ChildProcessSpawner.make((command) => {
        return Deferred.succeed(asked, undefined).pipe(Effect.andThen(Deferred.await(isLet)), Effect.andThen(spawner.spawn(command)));
      });
    }),
  };
});
