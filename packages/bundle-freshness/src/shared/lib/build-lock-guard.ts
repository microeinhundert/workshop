import { forAtMost, randomToken } from '@microeinhundert/effect-kit';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Clock, Duration, Effect, Equal, FileSystem, Function, Option, Path, Schedule, String } from 'effect';

import { GUARD_FOLDER, isTaken, type Owner, readOwner, writeOwner } from '#src/shared/lib/build-lock-owner.ts';
import { underSocketMutex } from '#src/shared/lib/build-lock-socket.ts';
import { hostId, isProcessLive } from '#src/shared/lib/process-liveness.ts';

/**
 * How old the take-over guard may be before it is taken to be left by a killed run where its owner record cannot say so
 * (a record that cannot be read, or one of another host, boot or process id namespace): a run holds it for a few
 * milliseconds. A guard whose holder lives on this host is never broken by age, however old: a holder that stalls (a
 * stopped process, a laptop asleep) keeps it.
 */
export const GUARD_STALE_AGE = Duration.seconds(10);

/**
 * The prefix of the folder a new guard's record is written into before the folder becomes the guard.
 */
const GUARD_NEW_PREFIX = `${GUARD_FOLDER}.new-`;

/**
 * The prefix of the folder a guard is moved to before it is removed, so that no one empties the guard's own path.
 */
const GUARD_GONE_PREFIX = `${GUARD_FOLDER}.gone-`;

/**
 * How often a run waits for the take-over guard.
 */
const GUARD_POLL = Duration.millis(50);

/**
 * How long a run that must have the guard tries for it: twice as long as a guard may stay held, so that a guard a
 * killed run left is broken first. Bounded by the time that passed, not by a count of tries, since each try runs a
 * process to judge the holder and takes far longer than {@link GUARD_POLL} on a loaded machine; and measured on the
 * monotonic clock (`forAtMost`), so a time of day that is set forward does not end the wait early.
 */
const GUARD_WAIT = Duration.times(GUARD_STALE_AGE, 2);

/**
 * When a run tries for the guard again: every {@link GUARD_POLL}, for {@link GUARD_WAIT}.
 */
const GUARD_SCHEDULE = Schedule.spaced(GUARD_POLL).pipe(forAtMost(GUARD_WAIT));

/**
 * The log event of a folder that could not be removed.
 */
const NOT_REMOVED = 'build_lock_not_removed';

/**
 * Logs the failure of a step of the lock that goes no further: the event, with the folder and the failure as `problem`.
 */
export const logNotRemoved = (folder: string, error: Error) => {
  return Effect.logWarning(NOT_REMOVED).pipe(
    Effect.annotateLogs({
      lock: folder,
      problem: causeProblem(error),
    }),
  );
};

/**
 * How long ago the folder was written; none where it is gone.
 */
export const ageOf = Effect.fn('ageOf')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;

  const info = yield* fileSystem.stat(folder).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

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
 * Whether the owner of a folder of the lock (the lock or its guard) is gone: the process its record names, where the
 * record is of this host; a record of another host, boot or namespace, or none that can be read, names no process to
 * ask about, so the folder is stale by its age alone, once it is older than the limit.
 */
export const isOwnerGone = Effect.fn('isOwnerGone')(function* (owner: Option.Option<typeof Owner.Type>, age: Duration.Duration, limit: Duration.Duration) {
  const here = yield* hostId();

  if (Option.isNone(owner) || owner.value.host !== here) {
    return Duration.isGreaterThan(age, limit);
  }

  const live = yield* isProcessLive(owner.value.pid);

  return !live;
});

/**
 * Where a folder of the lock is created: the folder it is beside, the prefix of the folder its record is written into
 * first, and the path it is renamed to.
 */
interface Place {
  readonly prefix: string;
  /**
   * The folder it is beside.
   */
  readonly root: string;
  readonly target: string;
}

/**
 * Creates a folder of the lock atomically: the owner record is written into a folder of its own beside it, and that
 * folder is renamed to the target's name. A rename onto a folder that has files in it fails (see `isTaken`), so it
 * never replaces one, and a killed run leaves a folder of its own beside the target, never a target without its record.
 */
export const createOwned = Effect.fn('createOwned')(function* (place: Place, owner: typeof Owner.Type) {
  const { prefix, root, target } = place;
  const fileSystem = yield* FileSystem.FileSystem;

  const staging = yield* fileSystem.makeTempDirectory({
    directory: root,
    prefix,
  });

  yield* writeOwner(staging, owner).pipe(
    Effect.andThen(fileSystem.rename(staging, target)),
    Effect.tapError(() => {
      return dropFolder(staging);
    }),
  );
});

/**
 * The token a record names; none where there is no record.
 */
const tokenOf = (owner: Option.Option<typeof Owner.Type>) => {
  return Option.map(owner, ({ token }) => {
    return token;
  });
};

/**
 * Moves the guard to a folder of its own beside it, so that its path is never a folder that is being emptied; gives
 * that folder, or none where the guard is gone.
 */
const moveGuardAside = Effect.fn('moveGuardAside')(function* (root: string, guard: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const suffix = yield* randomToken;
  const aside = path.join(root, String.concat(GUARD_GONE_PREFIX, suffix));

  return yield* fileSystem.rename(guard, aside).pipe(Effect.as(Option.some(aside)), Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * Settles a guard that was moved aside: removes it where it names the expected token, and moves it back where it names
 * another (a run took the guard between the look and the move). A rename back fails where a third run took the path in
 * between, and the folder goes.
 */
const settleMoved = Effect.fn('settleMoved')(function* (guard: string, aside: string, expected: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const found = yield* readOwner(aside);

  if (Equal.equals(tokenOf(found), expected)) {
    yield* dropFolder(aside);

    return;
  }

  yield* fileSystem.rename(aside, guard).pipe(
    Effect.catchIf(isTaken, () => {
      return dropFolder(aside);
    }),
  );
});

/**
 * Removes the guard, but only while it names the expected token (none: a guard with no record that can be read): the
 * token is read, the guard moves aside and the token is read again in the moved folder ({@link settleMoved}). A break
 * runs under the socket mutex ({@link takeGuard}), so no run that binds the socket takes the guard between these steps,
 * among the runs of one host and network namespace. Where the system has no such mutex, or a run beside this one does
 * not bind it (BuildLockMixedSocket.cfg), what stays is the gap between the look and the move, and between the two
 * renames: the residual assumption of `tooling/models/BuildLock.tla`. A holder's own `dropGuard` is outside the mutex:
 * its guard is not broken while it lives.
 */
const removeGuardNaming = Effect.fn('removeGuardNaming')(function* (root: string, guard: string, expected: Option.Option<string>) {
  const looked = yield* readOwner(guard);

  if (!Equal.equals(tokenOf(looked), expected)) {
    return;
  }

  const aside = yield* moveGuardAside(root, guard);

  if (Option.isSome(aside)) {
    yield* settleMoved(guard, aside.value, expected);
  }
});

/**
 * Breaks a guard whose holder is gone: a record of this host names a process that does not live, or a record that
 * cannot be read or is of another host is older than {@link GUARD_STALE_AGE}. Only the guard that was judged is removed
 * (see {@link removeGuardNaming}); a guard whose holder lives is left however old.
 */
const breakGuard = Effect.fn('breakGuard')(function* (root: string, guard: string) {
  const age = yield* ageOf(guard);

  if (Option.isNone(age)) {
    return;
  }

  const judged = yield* readOwner(guard);
  const gone = yield* isOwnerGone(judged, age.value, GUARD_STALE_AGE);

  if (gone) {
    yield* removeGuardNaming(root, guard, tokenOf(judged));
  }
});

/**
 * One try at the guard, without the socket mutex (`takeGuard`).
 */
const takeGuardUnlocked = Effect.fn('takeGuardUnlocked')(function* (root: string, holder: Holder, token: string) {
  const path = yield* Path.Path;
  const guard = path.join(root, GUARD_FOLDER);

  return yield* createOwned(
    {
      prefix: GUARD_NEW_PREFIX,
      root,
      target: guard,
    },
    {
      ...holder,
      token,
    },
  ).pipe(
    Effect.as(true),
    Effect.catchIf(isTaken, () => {
      return Effect.as(breakGuard(root, guard), false);
    }),
  );
});

/**
 * Takes the guard (`dist.lock.takeover`, a folder created atomically with its owner record): true where it did, false
 * where another run holds it. A guard whose holder is gone is broken (the next try takes it). A try, a break included,
 * runs under the socket mutex (`underSocketMutex`), which the system releases when a run is killed: no run that binds
 * the socket (among the runs of one host and network namespace) takes the path of the guard while another is between
 * its second look and its move; a run whose bind is refused goes on without it, with a warning, and a mutex another run
 * holds is a guard that is not free for now.
 */
const takeGuard = (root: string, holder: Holder, token: string) => {
  return underSocketMutex(root, takeGuardUnlocked(root, holder, token));
};

/**
 * Lets go of the guard, if it still names the token: a guard that was broken under a stalled run, and is another run's
 * now, is not this run's to remove.
 */
const dropGuard = Effect.fn('dropGuard')(function* (root: string, token: string) {
  const path = yield* Path.Path;

  yield* removeGuardNaming(root, path.join(root, GUARD_FOLDER), Option.some(token));
});

/**
 * Who takes the guard: the process and host that go into its owner record.
 */
export type Holder = Pick<typeof Owner.Type, 'host' | 'pid'>;

/**
 * The guard a run holds: its folder's root and the token its record names.
 */
interface Held {
  readonly root: string;
  readonly token: string;
}

/**
 * Runs the effect where the guard was taken, and gives its result; none where it was not. The guard goes with the
 * effect, however it ends.
 */
const underGuard = <Value, Failure, Services, TakeFailure, TakeServices>(held: Held, taking: Effect.Effect<boolean, TakeFailure, TakeServices>, effect: Effect.Effect<Value, Failure, Services>) => {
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

      return dropGuard(held.root, held.token);
    },
  );
};

/**
 * Runs the effect under the guard where the guard is free right now, and gives its result; none where another run holds
 * it.
 */
export const guarded = Effect.fn('guarded')(function* <Value, Failure, Services>(root: string, holder: Holder, effect: Effect.Effect<Value, Failure, Services>) {
  const token = yield* randomToken;

  return yield* underGuard(
    {
      root,
      token,
    },
    takeGuard(root, holder, token),
    effect,
  );
});

/**
 * Runs the effect under the guard, trying for it every {@link GUARD_POLL} up to twice as long as a guard may stay held,
 * and gives its result; none where it was never free. The wait is outside the guard's bracket, so that interrupting the
 * run ends it at once: for a step that is not a finalizer.
 */
export const guardedPolling = <Value, Failure, Services>(root: string, holder: Holder, effect: Effect.Effect<Value, Failure, Services>) => {
  return guarded(root, holder, effect).pipe(
    Effect.repeat({
      schedule: GUARD_SCHEDULE,
      until: Option.isSome,
    }),
  );
};

/**
 * Runs the effect under the guard, waiting for it up to twice as long as a guard may stay held, and gives its result;
 * none where it was never free. Only for a finalizer (the release of the lock), which no timeout can interrupt: the
 * wait is a repeat inside the guard's uninterruptible acquire, which a step that can be interrupted must not wait in
 * ({@link guardedPolling}).
 */
export const guardedAwait = Effect.fn('guardedAwait')(function* <Value, Failure, Services>(root: string, holder: Holder, effect: Effect.Effect<Value, Failure, Services>) {
  const token = yield* randomToken;

  const taking = takeGuard(root, holder, token).pipe(
    Effect.repeat({
      schedule: GUARD_SCHEDULE,
      until: (taken: boolean) => {
        return taken;
      },
    }),
  );

  return yield* underGuard(
    {
      root,
      token,
    },
    taking,
    effect,
  );
});
