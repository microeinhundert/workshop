import { Clock, Duration, Effect, type FileSystem, Function, Option, Path, type PlatformError, Ref } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { isAlive } from '#src/features/gate/api/gate-processes.ts';
import { entryAge, type GateStore, readHolder, readLock, readText, removeEntry, runFilesIn, takeMutex, tryLock } from '#src/features/gate/api/gate-store.ts';
import type { GateFailed } from '#src/features/gate/model/gate-failures.ts';
import { pidOf, type RunId, runnerPidOf } from '#src/features/gate/model/gate-run-id.ts';

/**
 * How old a clearing mutex must be before a waiter breaks it: clearing takes milliseconds, so a mutex this old was left
 * by a runner killed while it cleared.
 */
const MUTEX_STALE_AGE = Duration.seconds(10);

/**
 * A run waiting for the lock of its repository root: the lock, the run's id, the store, the time (epoch milliseconds) it
 * gives up at, how long it sleeps between tries, and what it does the first time it finds the lock held, with the
 * holder's id.
 */
export interface LockWait {
  readonly deadline: number;
  readonly lock: string;
  readonly onQueued: (holder: RunId) => Effect.Effect<void>;
  readonly poll: Duration.Duration;
  readonly runId: RunId;
  readonly store: GateStore;
}

/**
 * The process group id of a run, from its group file; none before its command started.
 */
export const runGroup = Effect.fn('runGroup')(function* (store: GateStore, runId: RunId) {
  const path = yield* Path.Path;
  const text = yield* readText(runFilesIn(path, store.runs, runId).group);

  return Option.flatMap(text, pidOf);
});

/**
 * Whether a run still lives: its runner (the process its id ends in) or its command's process group. A lock counts as
 * stale only when both are dead, so a runner killed while its command runs on still holds it.
 */
export const isRunAlive = Effect.fn('isRunAlive')(function* (store: GateStore, runId: RunId) {
  const group = yield* runGroup(store, runId);

  return yield* isAlive(runnerPidOf(runId), group);
});

/**
 * Under the mutex: whether the lock still names the same holder and that holder is still dead.
 */
const stillDead = Effect.fnUntraced(function* (store: GateStore, lock: string, holder: RunId) {
  const current = yield* readHolder(lock);

  if (!Option.contains(current, holder)) {
    return false;
  }

  return !(yield* isRunAlive(store, holder));
});

/**
 * How long an entry that names no run must have stood before a waiter clears it: a live holder may name itself in a
 * form this kit does not read, so only an entry as old as a dead clearer's mutex counts as left behind.
 */
const UNREADABLE_STALE_AGE = MUTEX_STALE_AGE;

/**
 * Whether the lock is there and names no run.
 */
const isUnreadable = (lock: string) => {
  return Effect.map(readLock(lock), Option.exists(Option.isNone));
};

/**
 * Under the mutex: whether the lock still cannot be read and has stood for {@link UNREADABLE_STALE_AGE}.
 */
const stillUnreadable = Effect.fnUntraced(function* (lock: string) {
  if (!(yield* isUnreadable(lock))) {
    return false;
  }

  const age = yield* entryAge(lock);

  return Option.exists(age, Duration.isGreaterThanOrEqualTo(UNREADABLE_STALE_AGE));
});

/**
 * Breaks a clearing mutex older than {@link MUTEX_STALE_AGE}, which a runner killed while it cleared left behind.
 */
const breakDeadMutex = Effect.fnUntraced(function* (mutex: string) {
  const age = yield* entryAge(mutex);

  if (Option.exists(age, Duration.isGreaterThanOrEqualTo(MUTEX_STALE_AGE))) {
    yield* removeEntry(mutex);
  }
});

/**
 * Clears a stale lock: takes the mutex (`<lock>.clearing`), so two waiters never both remove a lock, checks again that
 * the lock is stale and removes it only then, then releases the mutex. True when it held the mutex; false when another
 * waiter does, after breaking a mutex a dead clearer left. It runs uninterruptibly, so a stopped runner never leaves
 * the mutex behind.
 */
const clearStale = Effect.fnUntraced(function* <Requirements>(lock: string, stale: Effect.Effect<boolean, GateFailed | PlatformError.PlatformError, Requirements>) {
  const mutex = `${lock}.clearing`;
  const taken = yield* takeMutex(mutex);

  if (!taken) {
    yield* breakDeadMutex(mutex);

    return false;
  }

  yield* Effect.gen(function* () {
    if (yield* stale) {
      yield* removeEntry(lock);
    }
  }).pipe(Effect.ensuring(Effect.ignore(removeEntry(mutex))));

  return true;
}, Effect.uninterruptible);

/**
 * Sleeps until the next try, or answers that the run gives up: false once its deadline has passed.
 */
const waitForTurn = Effect.fnUntraced(function* (wait: LockWait) {
  const now = yield* Clock.currentTimeMillis;

  if (now >= wait.deadline) {
    return false;
  }

  yield* Effect.sleep(Duration.min(wait.poll, Duration.millis(wait.deadline - now)));

  return true;
});

/**
 * The services taking a lock runs on.
 */
type LockServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * One step after the lock was found held: a dead holder's lock is cleared and the run tries again at once; otherwise
 * the run announces the first holder it waits behind and sleeps. True to try again, false once the deadline passed.
 */
const afterHeld = Effect.fnUntraced(function* (wait: LockWait, announced: Ref.Ref<boolean>, holder: RunId) {
  const alive = yield* isRunAlive(wait.store, holder);

  if (!alive && (yield* clearStale(wait.lock, stillDead(wait.store, wait.lock, holder)))) {
    return true;
  }

  if (!(yield* Ref.getAndSet(announced, true))) {
    yield* wait.onQueued(holder);
  }

  return yield* waitForTurn(wait);
});

/**
 * One step after the lock was found held by an entry that names no run: the run sleeps the first time, and on a later
 * try clears the entry when it is still unreadable and has stood for {@link UNREADABLE_STALE_AGE}; otherwise it sleeps
 * again. True to try again, false once the deadline passed.
 */
const afterUnreadable = Effect.fnUntraced(function* (wait: LockWait, unreadable: Ref.Ref<boolean>) {
  if ((yield* Ref.getAndSet(unreadable, true)) && (yield* clearStale(wait.lock, stillUnreadable(wait.lock))) && !(yield* isUnreadable(wait.lock))) {
    return true;
  }

  return yield* waitForTurn(wait);
});

/**
 * What a run waiting for a lock remembers between tries: whether it announced a holder, and whether the lock could not
 * be read on its last try.
 */
interface LockWatch {
  readonly announced: Ref.Ref<boolean>;
  readonly unreadable: Ref.Ref<boolean>;
}

/**
 * Takes the lock for the run, waiting while a live run holds it, clearing it when its holder is dead or it stays
 * unreadable. True once the run holds the lock, false when its deadline passed first.
 */
const acquireWith = Effect.fnUntraced(function* (wait: LockWait, watch: LockWatch): Effect.fn.Return<boolean, GateFailed | PlatformError.PlatformError, LockServices> {
  if (yield* tryLock(wait.lock, wait.runId)) {
    return true;
  }

  const entry = yield* readLock(wait.lock);

  const again = yield* Option.match(entry, {
    onNone: () => {
      return Effect.as(Ref.set(watch.unreadable, false), true);
    },
    onSome: Option.match({
      onNone: () => {
        return afterUnreadable(wait, watch.unreadable);
      },
      onSome: (holder) => {
        return Effect.andThen(Ref.set(watch.unreadable, false), afterHeld(wait, watch.announced, holder));
      },
    }),
  });

  if (!again) {
    return false;
  }

  return yield* acquireWith(wait, watch);
});

/**
 * Takes the lock of the run's repository root (`tryLock`), waiting while a live run holds it and clearing it once both
 * its holder's runner and command group are dead (`isRunAlive`) or, on a later try, while it stays unreadable (an
 * entry that is no link to a run) and has stood for {@link UNREADABLE_STALE_AGE}; announces the first holder it waits behind with
 * `onQueued`. True once the run holds the lock, false when its deadline passed while it waited.
 */
export const acquireLock = Effect.fn('acquireLock')(function* (wait: LockWait) {
  const watch: LockWatch = {
    announced: yield* Ref.make(false),
    unreadable: yield* Ref.make(false),
  };

  return yield* acquireWith(wait, watch);
});

/**
 * Releases the run's lock: removes it only while it names the run and the run's command group is gone, so a child the
 * command left running keeps it until the next run finds the group dead.
 */
export const releaseLock = Effect.fn('releaseLock')(function* (store: GateStore, lock: string, runId: RunId) {
  const holder = yield* readHolder(lock);

  if (!Option.contains(holder, runId)) {
    return;
  }

  const group = yield* runGroup(store, runId);

  if (yield* isAlive(Option.none(), group)) {
    return;
  }

  yield* removeEntry(lock);
});

/**
 * Runs `use` while the run holds the lock of its repository root: waits for the lock as {@link acquireLock} does, runs
 * `use` once it is held and releases the lock after, however `use` ends; none, without running `use`, when the deadline
 * passed while it waited. The release is attached in the same uninterruptible step that takes the lock
 * (`Effect.acquireUseRelease`), so an interruption right after the lock is taken still releases it; the wait itself
 * stays interruptible, and an interruption while it waits releases a lock it took on the way.
 */
export const withLock = <Value, Failure, Requirements>(wait: LockWait, use: Effect.Effect<Value, Failure, Requirements>) => {
  /**
   * Releases the run's lock, ignoring a failure to look at it.
   */
  const release = Effect.ignore(releaseLock(wait.store, wait.lock, wait.runId));

  return Effect.acquireUseRelease(
    acquireLock(wait).pipe(Effect.interruptible, Effect.onInterrupt(Function.constant(release))),
    (held) => {
      if (!held) {
        return Effect.succeedNone;
      }

      return Effect.asSome(use);
    },
    (held) => {
      if (!held) {
        return Effect.void;
      }

      return release;
    },
  );
};
