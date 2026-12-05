import { Clock, Config, Duration, Effect, FileSystem, Option, Path, Predicate, Schedule } from 'effect';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

import { PackFailed } from './pack-failures.ts';

/**
 * The variable that keeps `ensureBuilt` from building, for the pretest step and the Vitest global setup alike: set by
 * the test that runs a nested Vitest on a stand-in package, whose bundle must stay as the case laid it out and whose
 * build would write into the real package. A run with it set builds nothing, and the bundled-bin tests stop on a bundle
 * that is not current (`tests/helpers/bundle-freshness.ts`); it is also the way to run the suites that need no bundle
 * where the build fails.
 */
export const NO_BUILD_VARIABLE = 'HARNESS_KIT_TEST_NO_BUILD';

/**
 * The folder, beside `dist/`, whose existence says that a run is building; creating it fails when it exists, atomically,
 * which makes it a lock between processes.
 */
export const LOCK_FOLDER = 'dist.lock';

/**
 * How old a lock may be before it is taken to be left by a killed run (a build takes under a minute, so ten minutes of
 * a lock with no one building is a build that never ended; waiting longer would stop every test run on a `SIGKILL`).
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
 * Whether the lock folder is older than {@link STALE_LOCK_AGE}; a lock that is gone is not.
 */
const isStale = Effect.fn('isStale')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;

  const info = yield* fileSystem.stat(lock).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  return Option.exists(
    Option.flatMap(info, ({ mtime }) => {
      return mtime;
    }),
    (time) => {
      return now - time.getTime() > Duration.toMillis(STALE_LOCK_AGE);
    },
  );
});

/**
 * Removes a lock older than {@link STALE_LOCK_AGE}. It moves the lock onto a folder of its own first (a rename, which
 * only one of the runs that find the lock stale can win), so that a lock another run took in the meantime is not removed
 * by two.
 */
const removeIfStale = Effect.fn('removeIfStale')(function* (root: string, lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const stale = yield* isStale(lock);

  if (!stale) {
    return;
  }

  const taken = yield* fileSystem.makeTempDirectory({
    directory: root,
    prefix: `${LOCK_FOLDER}.stale-`,
  });

  yield* fileSystem.rename(lock, taken).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.void;
    }),
  );
  yield* fileSystem.remove(taken, {
    force: true,
    recursive: true,
  });
});

/**
 * Creates the lock folder, which fails while another run holds it; the failure is retried every {@link LOCK_POLL}
 * until {@link LOCK_TIMEOUT}, a stale lock being removed between the tries.
 */
const takeLock = Effect.fn('takeLock')(function* (root: string, lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(lock).pipe(
    Effect.tapError(() => {
      return removeIfStale(root, lock);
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
});

/**
 * Removes the lock folder; a finalizer, so a failure to remove it is logged and goes no further.
 */
const releaseLock = Effect.fn('releaseLock')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(lock, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError(() => {
        return Effect.logWarning('build_lock_not_removed');
      }),
      Effect.ignore,
    );
});

/**
 * Takes the lock on the package's build for the scope; it goes with the scope, however the build ends.
 */
const buildLock = Effect.fn('buildLock')(function* (root: string) {
  const path = yield* Path.Path;
  const lock = path.join(root, LOCK_FOLDER);

  yield* Effect.acquireRelease(takeLock(root, lock), () => {
    return releaseLock(lock);
  });
});

/**
 * Runs `build` unless the bundle of the package at `root` is current for the given sources (`bundleProblem`: built, and
 * from the sources as they are now); tells whether it built. It is what the package's `pretest` steps and the Vitest
 * global setup run, so that `npm run test` never meets a bundle the bundled-bin tests stop on. It does nothing where
 * {@link NO_BUILD_VARIABLE} is true.
 *
 * Runs that start together build once: the check and the build run under {@link LOCK_FOLDER}, and a run that waited for
 * the lock checks again, finds the bundle the other built and builds nothing.
 */
export const ensureBuilt = Effect.fn('ensureBuilt')(function* <Failure, Services>(root: string, sources: readonly string[], build: Effect.Effect<unknown, Failure, Services>) {
  const leave = yield* Config.Boolean(NO_BUILD_VARIABLE).pipe(Config.withDefault(false));

  if (leave) {
    return false;
  }

  const current = yield* Effect.map(bundleProblem(root, sources), Option.isNone);

  if (current) {
    return false;
  }

  return yield* Effect.scoped(
    Effect.gen(function* () {
      yield* buildLock(root);

      const problem = yield* bundleProblem(root, sources);

      if (Option.isNone(problem)) {
        return false;
      }

      yield* build;

      return true;
    }),
  );
});
