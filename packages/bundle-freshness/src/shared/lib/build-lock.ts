import { randomToken } from '@microeinhundert/effect-kit';
import { Config, Duration, Effect, FileSystem, Option, Path, type PlatformError, Schedule, String } from 'effect';

import { ageOf, createOwned, dropFolder, guarded, guardedAwait, guardedPolling, type Holder, isOwnerGone, logNotRemoved } from '#src/shared/lib/build-lock-guard.ts';
import { GUARD_FOLDER, HeldLockCheck, HeldLockToken, isTaken, LOCK_FOLDER, LOCK_TOKEN_VARIABLE, type Owner, readOwner, rewriteOwner } from '#src/shared/lib/build-lock-owner.ts';
import { hostId, ownPid } from '#src/shared/lib/process-liveness.ts';
import { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * How old a lock may be before it is taken to be left by a killed run where its owner record cannot say so: a record
 * that cannot be read, or one of another host, boot or process id namespace, whose process id means nothing here. A
 * build takes under a minute, so ten minutes of a lock with no one building is a build that never ended. A lock whose
 * owner process lives is never taken over by age, however old; one whose owner process is gone is taken over at once.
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
 * The prefix of the folder a new lock's record is written into before the folder becomes the lock.
 */
const NEW_PREFIX = `${LOCK_FOLDER}.new-`;

/**
 * The prefix of the folder a lock is moved to before it is removed, so that no one ever empties the lock's own path.
 */
const TAKEN_PREFIX = `${LOCK_FOLDER}.taken-`;

/**
 * Whether the folder at the lock's path is stale (see `isOwnerGone`: its owner process is gone, or, where the record
 * names none, it is older than {@link STALE_LOCK_AGE}); false where there is none.
 */
const isStale = Effect.fn('isStale')(function* (lock: string) {
  const age = yield* ageOf(lock);

  if (Option.isNone(age)) {
    return false;
  }

  const owner = yield* readOwner(lock);

  return yield* isOwnerGone(owner, age.value, STALE_LOCK_AGE);
});

/**
 * The log event of a lock a release could not remove because the take-over guard was never free.
 */
const NOT_RELEASED = 'build_lock_not_released';

/**
 * Whether the lock names the token.
 */
const isHeldBy = Effect.fn('isHeldBy')(function* (lock: string, token: string) {
  const owner = yield* readOwner(lock);

  return Option.exists(owner, (held) => {
    return held.token === token;
  });
});

/**
 * Removes the lock: it moves to a folder of its own beside it and goes from there, so that the lock's path is never a
 * folder that is being emptied, which a new lock would replace. It runs only under the guard, with the lock it judged.
 */
const removeLock = Effect.fn('removeLock')(function* (root: string, lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const suffix = yield* randomToken;
  const taken = path.join(root, String.concat(TAKEN_PREFIX, suffix));

  const moved = yield* fileSystem.rename(lock, taken).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(false);
    }),
  );

  if (moved) {
    yield* dropFolder(taken);
  }
});

/**
 * Takes over a stale lock without ever removing a fresh one. A first look, with no guard, lets a run that waits on a
 * live lock go on waiting without touching the guard. Where the lock looks stale the run takes the guard, looks again
 * and only then removes the lock: while it holds the guard no other run removes, moves or rewrites the lock, and a new
 * lock cannot replace one that has files in it, so the lock it judged stale is the lock it removes. Where the guard is
 * held, the run goes back to waiting; the next poll tries again.
 */
const takeOver = Effect.fn('takeOver')(function* (root: string, lock: string, holder: Holder) {
  const stale = yield* isStale(lock);

  if (!stale) {
    return;
  }

  yield* guarded(
    root,
    holder,
    Effect.gen(function* () {
      const still = yield* isStale(lock);

      if (still) {
        yield* removeLock(root, lock);
      }
    }),
  );
});

/**
 * Removes the lock, but only while it names the run's own token: a lock that was taken over and is now another run's is
 * not this run's to remove. It goes under the guard, so that no take-over moves the lock between the look and the
 * removal. A finalizer, so a failure is logged, with its cause, and goes no further; so is a guard that was never free
 * in twice the time a guard may stay held, where the lock stays (named by this process, so it goes stale once the
 * process ends).
 */
const releaseLock = Effect.fn('releaseLock')(
  function* (root: string, lock: string, owner: typeof Owner.Type) {
    const released = yield* guardedAwait(
      root,
      owner,
      Effect.gen(function* () {
        const mine = yield* isHeldBy(lock, owner.token);

        if (mine) {
          yield* removeLock(root, lock);
        }
      }),
    );

    if (Option.isNone(released)) {
      yield* Effect.logWarning(NOT_RELEASED).pipe(
        Effect.annotateLogs({
          lock,
        }),
      );
    }
  },
  (release, _root, lock) => {
    return release.pipe(
      Effect.tapError((error) => {
        return logNotRemoved(lock, error);
      }),
      Effect.ignore,
    );
  },
);

/**
 * Creates the lock atomically (see `createOwned`): the owner record is written into a folder of its own beside it, and
 * that folder is renamed to the lock's name, so a rename onto a folder that has files in it fails and it never replaces
 * a lock. A folder that holds nothing, as an older version left between its two steps, is replaced.
 */
const createLock = (root: string, lock: string, owner: typeof Owner.Type) => {
  return createOwned(
    {
      prefix: NEW_PREFIX,
      root,
      target: lock,
    },
    owner,
  );
};

/**
 * One try at the lock: creates it, which fails while another run holds it. The resource is the held lock, released with
 * the scope; only the creation is uninterruptible, so the wait around it is not.
 */
const tryLock = Effect.fn('tryLock')(function* (root: string, lock: string, owner: typeof Owner.Type) {
  yield* Effect.acquireRelease(createLock(root, lock, owner), () => {
    return releaseLock(root, lock, owner);
  });
});

/**
 * Retries a try at the lock every {@link LOCK_POLL} while the lock is taken, until {@link LOCK_TIMEOUT}.
 */
const waitFor = <Services>(lock: string, attempt: Effect.Effect<void, PlatformError.PlatformError, Services>) => {
  return attempt.pipe(
    Effect.retry({
      schedule: Schedule.spaced(LOCK_POLL),
      while: isTaken,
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
};

/**
 * Takes the lock on the package's build for the scope, and gives its token; it goes with the scope, however the build
 * ends, and a run waiting for it is interrupted at once. The wait retries the single try every {@link LOCK_POLL} until
 * {@link LOCK_TIMEOUT}, a stale lock being taken over between the tries.
 */
export const buildLock = Effect.fn('buildLock')(function* (root: string) {
  const path = yield* Path.Path;
  const lock = path.join(root, LOCK_FOLDER);
  const pid = yield* ownPid();
  const host = yield* hostId();
  const token = yield* randomToken;

  yield* waitFor(
    lock,
    tryLock(root, lock, {
      host,
      pid,
      token,
    }).pipe(
      Effect.catchIf(isTaken, (error) => {
        return takeOver(root, lock, {
          host,
          pid,
        }).pipe(
          Effect.tapError((cause) => {
            return logNotRemoved(lock, cause);
          }),
          Effect.ignore,
          Effect.andThen(Effect.fail(error)),
        );
      }),
    ),
  );

  return token;
});

/**
 * Makes the build the holder of its parent's lock, where the lock still names the parent's token: under the guard, the
 * record's process id becomes the build's own, so that the lock stays held while the build runs on, if the parent is
 * killed. False where the lock names another token or is gone (a stale or made-up token). It waits for the guard like
 * the take-over does, outside the guard's bracket so that an interrupt ends it at once, and fails where the guard was
 * never free: the build is the child of a run that holds the lock, so waiting for the lock itself would wait for its
 * parent.
 */
const adoptLock = Effect.fn('adoptLock')(function* (root: string, lock: string, token: string) {
  const pid = yield* ownPid();
  const host = yield* hostId();

  const adopted = yield* guardedPolling(
    root,
    {
      host,
      pid,
    },
    Effect.gen(function* () {
      const mine = yield* isHeldBy(lock, token);

      if (mine) {
        yield* rewriteOwner(lock, {
          host,
          pid,
          token,
        });
      }

      return mine;
    }),
  );

  if (Option.isNone(adopted)) {
    return yield* PackFailed.make({
      message: `the build could not take the lock ${lock} over from its parent: the take-over guard was held by another run for too long; remove ${GUARD_FOLDER} if no build is running.`,
    });
  }

  return adopted.value;
});

/**
 * Fails where the lock no longer names the token.
 */
const assertHeld = (lock: string, token: string) => {
  return isHeldBy(lock, token).pipe(
    Effect.filterOrFail(
      (mine) => {
        return mine;
      },
      () => {
        return PackFailed.make({
          message: `the build lost its lock ${lock} to another run and swaps nothing.`,
        });
      },
    ),
    Effect.asVoid,
  );
};

/**
 * Runs the effect with the check that the lock still names the token, which a build runs just before it swaps `dist/`:
 * one that lost its lock fails instead of swapping beside the run that holds it now.
 */
export const holding = Effect.fn('holding')(function* <Value, Failure, Services>(lock: string, token: string, effect: Effect.Effect<Value, Failure, Services>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const check = assertHeld(lock, token).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));

  return yield* Effect.provideService(effect, HeldLockCheck, check);
});

/**
 * Runs the effect (a build of `dist/`) under the lock on the package at `root`, unless the run that started it holds
 * the lock already: it passes its token in `HeldLockToken` in the same process, or in {@link LOCK_TOKEN_VARIABLE} to a
 * child process, trusted only while the lock names that token,
 * so a stale or made-up value never skips the lock. A build that trusts the token takes the record over (`adoptLock`).
 * The effect finds, in `HeldLockCheck`, the check that the lock is still its own.
 */
export const underBuildLock = Effect.fn('underBuildLock')(function* <Value, Failure, Services>(root: string, effect: Effect.Effect<Value, Failure, Services>) {
  const path = yield* Path.Path;
  const lock = path.join(root, LOCK_FOLDER);
  const heldLockToken = yield* HeldLockToken;
  const passedToken = yield* Config.String(LOCK_TOKEN_VARIABLE).pipe(Config.option);

  // Neither token names its lock, so each is tried, the one held in the process first. One the lock does not name (a
  // stale or made-up one, or the token of another package's lock) is not trusted: the build takes a lock of its own.
  const inherited = yield* Effect.findFirst([...Option.toArray(heldLockToken), ...Option.toArray(passedToken)], (token) => {
    return adoptLock(root, lock, token);
  });

  if (Option.isSome(inherited)) {
    return yield* holding(lock, inherited.value, effect);
  }

  return yield* Effect.scoped(
    Effect.gen(function* () {
      const token = yield* buildLock(root);

      return yield* holding(lock, token, effect);
    }),
  );
});
