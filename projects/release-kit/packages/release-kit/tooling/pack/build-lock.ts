import { ownProcessId, signalProcess } from '@microeinhundert/effect-kit';
import { Console, Duration, Effect, FileSystem, Number as Numbers, Option, Path, type PlatformError, Predicate, Ref, Schedule, String } from 'effect';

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
 * The text of the lock, which names the process that holds it; empty where the lock is gone.
 */
const readRecord = Effect.fn('readRecord')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(lock).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );

  return String.trim(text);
});

/**
 * Whether the record of a lock names a process that is gone, which left it behind when it was killed. A record that
 * cannot be read as a process id (a run that has created the file and not yet written it) is not stale.
 */
const isStale = Effect.fn('isStale')(function* (record: string) {
  const pid = Numbers.parse(record);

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
 * Removes the lock when it still holds this process's id: a lock that was taken over and is now another run's is not
 * this run's to remove. A finalizer, so a failure is a defect.
 */
const release = Effect.fn('release')(function* (lock: string, pid: number) {
  const fileSystem = yield* FileSystem.FileSystem;

  if ((yield* readRecord(lock)) === `${pid}`) {
    yield* fileSystem.remove(lock, {
      force: true,
    });
  }
});

/**
 * Removes the lock of a process that is gone, and tells whether it did. The lock is read again just before the removal
 * and goes only if it still holds the process id that was judged, so a lock another run took in the meantime stays. One
 * window remains: a run that takes the lock between that read and the removal loses it, and the build it then runs
 * races the one that removed the lock.
 */
const takeOver = Effect.fn('takeOver')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const judged = yield* readRecord(lock);

  if (!(yield* isStale(judged))) {
    return false;
  }

  if ((yield* readRecord(lock)) !== judged) {
    return false;
  }

  yield* fileSystem.remove(lock, {
    force: true,
  });

  return true;
});

/**
 * Takes the lock over where its process is gone, and notes that in the flag.
 */
const noteTakeOver = Effect.fn('noteTakeOver')(function* (lock: string, reclaimed: Ref.Ref<boolean>) {
  if (yield* takeOver(lock)) {
    yield* Ref.set(reclaimed, true);
  }
});

/**
 * The line a run waiting for another's lock writes once.
 */
const WAITING = "waiting for another run's build of dist/ (dist.lock)";

/**
 * The log event of a stale lock that could not be taken over, so that a wait that ends in a timeout has its cause.
 */
const TAKE_OVER_FAILED = 'build_lock_take_over_failed';

/**
 * Logs a failure to take a lock over, the first one of a wait only: a failure that persists would otherwise fill the
 * log with a warning on every poll.
 */
const logTakeOverFailed = (lock: string, logged: Ref.Ref<boolean>) => {
  return Effect.fn('logTakeOverFailed')(function* (error: PlatformError.PlatformError) {
    if (yield* Ref.getAndSet(logged, true)) {
      return;
    }

    yield* Effect.logWarning(TAKE_OVER_FAILED).pipe(
      Effect.annotateLogs({
        lock,
        reason: error.message,
      }),
    );
  });
};

/**
 * One try at the lock: creates it with this process's id, which fails while another run holds it. The creation acquires
 * the lock, which the scope releases, and an acquisition is uninterruptible, so an interrupt never leaves a lock
 * behind; the waiting around it is not.
 */
const attempt = Effect.fn('attempt')(function* (lock: string, pid: number) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* Effect.acquireRelease(
    fileSystem.writeFileString(lock, `${pid}`, {
      flag: 'wx',
    }),
    () => {
      return Effect.orDie(release(lock, pid));
    },
  );
});

/**
 * Takes the lock at `lock` for the scope and tells whether it took over the lock of a process that is gone. A run that
 * finds it held says so once and retries every {@link LOCK_POLL}, taking a stale lock over between the tries, until
 * {@link LOCK_TIMEOUT}; the wait is interruptible. The lock goes with the scope, however the build ends.
 */
const holdLock = Effect.fn('holdLock')(function* (lock: string) {
  const pid = yield* ownProcessId;
  const reclaimed = yield* Ref.make(false);
  const logged = yield* Ref.make(false);

  const waitFor = noteTakeOver(lock, reclaimed).pipe(
    Effect.tapError(logTakeOverFailed(lock, logged)),
    Effect.ignore,
    Effect.andThen(attempt(lock, pid)),
    Effect.retry({
      schedule: Schedule.spaced(LOCK_POLL),
      while: isTaken,
    }),
  );

  yield* attempt(lock, pid).pipe(
    Effect.catchIf(isTaken, () => {
      return Console.error(WAITING).pipe(Effect.andThen(waitFor));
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

  return yield* Ref.get(reclaimed);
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
 * a time, so the effect checks again, finds the build the first made and builds nothing. The effect is told whether
 * the run took over the lock of a process that is gone, whose build then never ended, whatever it left in `dist/`.
 */
export const underBuildLock = Effect.fn('underBuildLock')(function* <Value, Failure, Services>(root: string, effect: (reclaimed: boolean) => Effect.Effect<Value, Failure, Services>) {
  const path = yield* Path.Path;

  return yield* Effect.scoped(
    Effect.gen(function* () {
      const reclaimed = yield* holdLock(path.join(root, LOCK_FILE));

      return yield* effect(reclaimed);
    }),
  );
});
