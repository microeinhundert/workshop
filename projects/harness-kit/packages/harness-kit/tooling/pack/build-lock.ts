import { Clock, Config, Duration, Effect, Equal, FileSystem, Function, Option, Path, type PlatformError, Predicate, Schedule, String } from 'effect';

import { isAlive } from '#src/features/gate/api/gate-processes.ts';

import { LOCK_FOLDER, LOCK_TOKEN_VARIABLE, newToken, type Owner, ownPid, readOwner, writeOwner } from './build-lock-owner.ts';
import { PackFailed } from './pack-failures.ts';

/**
 * How old a lock may be before it is taken to be left by a killed run whatever its owner record says (an unreadable
 * record, a process id another process has since taken): a build takes under a minute, so ten minutes of a lock with
 * no one building is a build that never ended. A lock whose owner process is gone is taken over at once.
 */
export const STALE_LOCK_AGE = Duration.minutes(10);

/**
 * How often a run waits on a lock held by another.
 */
const LOCK_POLL = Duration.millis(100);

/**
 * How long a run waits for a lock: a little longer than a lock may stay held, so that a stale one is taken over first.
 */
const LOCK_TIMEOUT = Duration.minutes(11);

/**
 * Whether the process with the given id lives; a shell that cannot be asked counts as alive, so that no lock is taken
 * over on a guess.
 */
const isProcessAlive = (pid: number) => {
  return isAlive(Option.some(pid), Option.none()).pipe(Effect.orElseSucceed(Function.constTrue));
};

/**
 * Whether the process the owner record names is gone; a lock with no readable record names none.
 */
const isOwnerGone = Effect.fn('isOwnerGone')(function* (owner: Option.Option<typeof Owner.Type>) {
  if (Option.isNone(owner)) {
    return false;
  }

  const alive = yield* isProcessAlive(owner.value.pid);

  return !alive;
});

/**
 * What the lock folder is now, as a take-over needs to know it: who its record names, its inode, and whether it is
 * stale (its owner process gone, or older than {@link STALE_LOCK_AGE}); none where the lock is gone.
 */
const inspect = Effect.fn('inspect')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;

  const info = yield* fileSystem.stat(lock).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  if (Option.isNone(info)) {
    return Option.none();
  }

  const owner = yield* readOwner(lock);
  const gone = yield* isOwnerGone(owner);

  const old = Option.exists(info.value.mtime, (time) => {
    return now - time.getTime() > Duration.toMillis(STALE_LOCK_AGE);
  });

  return Option.some({
    ino: info.value.ino,
    stale: gone || old,
    token: Option.map(owner, ({ token }) => {
      return token;
    }),
  });
});

/**
 * The log event of a lock that could not be removed.
 */
const NOT_REMOVED = 'build_lock_not_removed';

/**
 * The log event of a lock that could not be moved back.
 */
const NOT_RESTORED = 'build_lock_not_restored';

/**
 * Logs the failure of a step of the lock that goes no further: the event, with the folder and the cause.
 */
const logFailure = (event: Effect.Effect<void>, lock: string, error: PlatformError.PlatformError) => {
  return event.pipe(
    Effect.annotateLogs({
      cause: error.message,
      lock,
    }),
  );
};

/**
 * Moves the lock to a folder of its own beside it, which only one of the runs that find it stale can win; the folder's
 * path, or none where the lock was already gone.
 */
const moveAside = Effect.fn('moveAside')(function* (root: string, lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const suffix = yield* newToken();
  const taken = path.join(root, String.concat(`${LOCK_FOLDER}.taken-`, suffix));

  return yield* fileSystem.rename(lock, taken).pipe(
    Effect.as(Option.some(taken)),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );
});

/**
 * Whether the moved folder is still the lock that was inspected: the same token and inode.
 */
const isSameLock = Effect.fn('isSameLock')(function* (taken: string, seen: { readonly ino: Option.Option<bigint>; readonly token: Option.Option<string> }) {
  const now = yield* inspect(taken);

  return Option.exists(now, ({ ino, token }) => {
    return Equal.equals(token, seen.token) && Equal.equals(ino, seen.ino);
  });
});

/**
 * Settles a lock that was moved aside: removes it where it is the lock that was judged stale, and puts it back where it
 * is not.
 */
const settle = Effect.fn('settle')(function* (taken: string, lock: string, same: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (same) {
    yield* fileSystem.remove(taken, {
      force: true,
      recursive: true,
    });

    return;
  }

  yield* fileSystem.rename(taken, lock).pipe(
    Effect.tapError((error) => {
      return logFailure(Effect.logWarning(NOT_RESTORED), lock, error);
    }),
    Effect.ignore,
  );
});

/**
 * Takes over a stale lock without ever removing a fresh one: the lock moves aside, and only when that folder is the lock
 * that was judged stale (the same token and inode as when it was inspected) is it removed. A lock another run took in
 * the meantime and that was moved by mistake moves back; a rename onto a lock with a record in it fails, so it never
 * replaces a newer one.
 */
const takeOver = Effect.fn('takeOver')(function* (root: string, lock: string) {
  const seen = yield* inspect(lock);

  if (Option.isNone(seen) || !seen.value.stale) {
    return;
  }

  const taken = yield* moveAside(root, lock);

  if (Option.isNone(taken)) {
    return;
  }

  const same = yield* isSameLock(taken.value, seen.value);

  yield* settle(taken.value, lock, same);
});

/**
 * Removes the lock folder, but only while it names the run's own token: a lock that was taken over and is now another
 * run's is not this run's to remove. A finalizer, so a failure is logged, with its cause, and goes no further.
 */
const releaseLock = Effect.fn('releaseLock')(
  function* (lock: string, token: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const owner = yield* readOwner(lock);

    const mine = Option.exists(owner, (held) => {
      return held.token === token;
    });

    if (!mine) {
      return;
    }

    yield* fileSystem.remove(lock, {
      force: true,
      recursive: true,
    });
  },
  (release, lock) => {
    return release.pipe(
      Effect.tapError((error) => {
        return logFailure(Effect.logWarning(NOT_REMOVED), lock, error);
      }),
      Effect.ignore,
    );
  },
);

/**
 * Removes a lock folder that was created but could not be given its record; a failure is logged and goes no further.
 */
const dropHalfLock = Effect.fn('dropHalfLock')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(lock, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return logFailure(Effect.logWarning(NOT_REMOVED), lock, error);
      }),
      Effect.ignore,
    );
});

/**
 * One try at the lock: creates the folder, which fails while another run holds it, and writes the owner record into it.
 * The resource is the held lock, released with the scope; only these two steps are uninterruptible, so the wait around
 * them is not.
 */
const tryLock = Effect.fn('tryLock')(function* (lock: string, pid: number, token: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const create = Effect.andThen(
    fileSystem.makeDirectory(lock),
    writeOwner(lock, {
      pid,
      token,
    }).pipe(
      Effect.tapError(() => {
        return dropHalfLock(lock);
      }),
    ),
  );

  yield* Effect.acquireRelease(create, () => {
    return releaseLock(lock, token);
  });
});

/**
 * Takes the lock on the package's build for the scope, and gives its token; it goes with the scope, however the build
 * ends, and a run waiting for it is interrupted at once. The wait retries the single try every {@link LOCK_POLL} until
 * {@link LOCK_TIMEOUT}, a stale lock being taken over between the tries.
 */
export const buildLock = Effect.fn('buildLock')(function* (root: string) {
  const path = yield* Path.Path;
  const lock = path.join(root, LOCK_FOLDER);
  const pid = yield* ownPid();
  const token = yield* newToken();

  yield* tryLock(lock, pid, token).pipe(
    Effect.tapError((error) => {
      if (Predicate.isTagged(error.reason, 'AlreadyExists')) {
        return takeOver(root, lock);
      }

      return Effect.void;
    }),
    Effect.retry({
      schedule: Schedule.spaced(LOCK_POLL),
      while: ({ reason }) => {
        return Predicate.isTagged(reason, 'AlreadyExists');
      },
    }),
    Effect.timeoutOrElse({
      duration: LOCK_TIMEOUT,
      orElse: () => {
        return PackFailed.make({
          message: `another run held ${lock} for over ${Duration.format(LOCK_TIMEOUT)}; remove it if no build is running.`,
        });
      },
    }),
  );

  return token;
});

/**
 * Runs the effect (a build of `dist/`) under the lock on the package at `root`, unless the run that started it holds the
 * lock already: it passes its token in {@link LOCK_TOKEN_VARIABLE}, trusted only while the lock names that token, so a
 * stale or made-up value never skips the lock.
 */
export const underBuildLock = Effect.fn('underBuildLock')(function* <Value, Failure, Services>(root: string, effect: Effect.Effect<Value, Failure, Services>) {
  const path = yield* Path.Path;
  const inherited = yield* Config.String(LOCK_TOKEN_VARIABLE).pipe(Config.option);
  const owner = yield* readOwner(path.join(root, LOCK_FOLDER));

  const heldByParent =
    Option.isSome(inherited) &&
    Option.exists(owner, ({ token }) => {
      return token === inherited.value;
    });

  if (heldByParent) {
    return yield* effect;
  }

  return yield* Effect.scoped(Effect.andThen(buildLock(root), effect));
});
