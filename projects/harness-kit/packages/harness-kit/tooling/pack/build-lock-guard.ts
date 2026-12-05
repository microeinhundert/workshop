import { Clock, Duration, Effect, FileSystem, Option, Path, type PlatformError, Schedule } from 'effect';

import { GUARD_FOLDER } from './build-lock-owner.ts';

/**
 * How old the take-over guard may be before it is taken to be left by a killed run: a run holds it for a few
 * milliseconds.
 */
export const GUARD_STALE_AGE = Duration.seconds(10);

/**
 * How often a run waits for the take-over guard.
 */
const GUARD_POLL = Duration.millis(50);

/**
 * How many times a run that must have the guard (a release) tries for it: twice as long as a guard may stay held, so that
 * a guard a killed run left is broken first.
 */
const GUARD_TRIES = Math.ceil((Duration.toMillis(GUARD_STALE_AGE) * 2) / Duration.toMillis(GUARD_POLL));

/**
 * The log event of a folder that could not be removed.
 */
const NOT_REMOVED = 'build_lock_not_removed';

/**
 * Logs the failure of a step of the lock that goes no further: the event, with the folder and the cause.
 */
export const logNotRemoved = (folder: string, error: PlatformError.PlatformError) => {
  return Effect.logWarning(NOT_REMOVED).pipe(
    Effect.annotateLogs({
      cause: error.message,
      lock: folder,
    }),
  );
};

/**
 * How long ago the folder was written; none where it is gone.
 */
export const ageOf = Effect.fn('ageOf')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;

  const info = yield* fileSystem.stat(folder).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  return Option.flatMap(info, ({ mtime }) => {
    return Option.map(mtime, (time) => {
      return Duration.millis(now - time.getTime());
    });
  });
});

/**
 * Removes a folder and everything in it; a failure is logged and goes no further.
 */
export const dropFolder = Effect.fn('dropFolder')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(folder, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return logNotRemoved(folder, error);
      }),
      Effect.ignore,
    );
});

/**
 * Takes the guard (`dist.lock.takeover`, a folder): true where it did, false where another run holds it. A guard older
 * than {@link GUARD_STALE_AGE} was left by a killed run and is removed (the next try takes it); that removal is not itself
 * guarded, which assumes that no run is stopped between looking at a guard and removing it for longer than a guard may
 * live.
 */
const takeGuard = Effect.fn('takeGuard')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const guard = path.join(root, GUARD_FOLDER);

  return yield* fileSystem.makeDirectory(guard).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'AlreadyExists', () => {
      return Effect.gen(function* () {
        const age = yield* ageOf(guard);

        if (Option.exists(age, Duration.isGreaterThan(GUARD_STALE_AGE))) {
          yield* dropFolder(guard);
        }

        return false;
      });
    }),
  );
});

/**
 * Lets go of the guard.
 */
const dropGuard = Effect.fn('dropGuard')(function* (root: string) {
  const path = yield* Path.Path;

  yield* dropFolder(path.join(root, GUARD_FOLDER));
});

/**
 * Runs the effect where the guard was taken, and gives its result; none where it was not. The guard goes with the effect,
 * however it ends.
 */
const underGuard = <Value, Failure, Services, TakeFailure, TakeServices>(root: string, taking: Effect.Effect<boolean, TakeFailure, TakeServices>, effect: Effect.Effect<Value, Failure, Services>) => {
  return Effect.acquireUseRelease(
    taking,
    (taken) => {
      if (!taken) {
        return Effect.succeedNone;
      }

      return Effect.asSome(effect);
    },
    (taken) => {
      if (!taken) {
        return Effect.void;
      }

      return dropGuard(root);
    },
  );
};

/**
 * Runs the effect under the guard where the guard is free right now, and gives its result; none where another run holds
 * it.
 */
export const guarded = <Value, Failure, Services>(root: string, effect: Effect.Effect<Value, Failure, Services>) => {
  return underGuard(root, takeGuard(root), effect);
};

/**
 * Runs the effect under the guard, waiting for it up to twice as long as a guard may stay held; none where it was never
 * free. For a finalizer, which no timeout can interrupt: the wait is a count of tries.
 */
export const guardedAwait = <Value, Failure, Services>(root: string, effect: Effect.Effect<Value, Failure, Services>) => {
  const taking = takeGuard(root).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(GUARD_POLL),
      times: GUARD_TRIES,
      until: (taken: boolean) => {
        return taken;
      },
    }),
  );

  return underGuard(root, taking, effect);
};
