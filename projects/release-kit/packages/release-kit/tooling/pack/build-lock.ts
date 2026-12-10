import { ownProcessId, signalProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Number as Numbers, Option, Path, type PlatformError, Predicate, Schedule, String } from 'effect';

import { BuildFailed } from '#tooling/pack/build-failures.ts';

/**
 * The file, beside `dist/`, whose existence says that a run is building. It holds the process id of that run and is
 * created with the flag that fails where the file exists, so one run holds it at a time.
 */
export const LOCK_FILE = 'dist.lock';

/**
 * How often a run waits on a lock held by another.
 */
const LOCK_POLL = Duration.millis(100);

/**
 * How long a run waits for a lock: a build takes well under a minute, so a lock held this long names a run that is
 * stuck or a lock no process id can judge (a record that was never written, one of another host).
 */
const LOCK_TIMEOUT = Duration.minutes(5);

/**
 * Whether the failure of a create is that the lock is there already.
 */
const isTaken = (error: PlatformError.PlatformError) => {
  return Predicate.isTagged(error.reason, 'AlreadyExists');
};

/**
 * Whether the lock names a process that is gone, which left it behind when it was killed. A lock whose record cannot be
 * read as a process id (a run that has created the file and not yet written it) is not stale.
 */
const isStale = Effect.fn('isStale')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(lock).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );

  const pid = Numbers.parse(String.trim(text));

  if (Option.isNone(pid)) {
    return false;
  }

  const outcome = yield* signalProcess({
    group: false,
    id: pid.value,
    signal: 'probe',
  });

  return outcome === 'gone';
});

/**
 * Removes the lock of a process that is gone. Two runs that judge the same lock stale at once can both remove it, the
 * second a lock the first has just taken; a build that then runs twice is the worst of it, and the lock is never
 * taken from a live process.
 */
const takeOver = Effect.fn('takeOver')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const stale = yield* isStale(lock);

  if (stale) {
    yield* fileSystem.remove(lock, {
      force: true,
    });
  }
});

/**
 * Creates the lock with this process's id, retrying every {@link LOCK_POLL} while another run holds it (a stale lock is
 * taken over between the tries) until {@link LOCK_TIMEOUT}.
 */
const createLock = Effect.fn('createLock')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const pid = yield* ownProcessId;

  yield* fileSystem
    .writeFileString(lock, `${pid}`, {
      flag: 'wx',
    })
    .pipe(
      Effect.catchIf(isTaken, (error) => {
        return takeOver(lock).pipe(Effect.ignore, Effect.andThen(Effect.fail(error)));
      }),
      Effect.retry({
        schedule: Schedule.spaced(LOCK_POLL),
        while: isTaken,
      }),
      Effect.timeoutOrElse({
        duration: LOCK_TIMEOUT,
        orElse: () => {
          return BuildFailed.make({
            message: `another run held ${lock} for over ${Duration.format(LOCK_TIMEOUT)}; remove it if no build is running.`,
          });
        },
      }),
    );
});

/**
 * Takes the lock at `lock` for the scope; it goes with the scope, however the build ends.
 */
const holdLock = Effect.fn('holdLock')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* Effect.acquireRelease(createLock(lock), () => {
    return fileSystem
      .remove(lock, {
        force: true,
      })
      .pipe(Effect.orDie);
  });
});

/**
 * Whether a run holds the lock on the package at `root` right now.
 */
export const isLocked = Effect.fn('isLocked')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(root, LOCK_FILE));
});

/**
 * Runs the effect (a build of `dist/`) under the lock on the package at `root`: runs that start together take it one at
 * a time, so the effect checks again, finds the build the first made and builds nothing.
 */
export const underBuildLock = Effect.fn('underBuildLock')(function* <Value, Failure, Services>(root: string, effect: Effect.Effect<Value, Failure, Services>) {
  const path = yield* Path.Path;

  return yield* Effect.scoped(
    Effect.gen(function* () {
      yield* holdLock(path.join(root, LOCK_FILE));

      return yield* effect;
    }),
  );
});
