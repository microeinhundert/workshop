import { Config, Effect, Option, Path } from 'effect';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

import { HeldLockToken, LOCK_FOLDER } from './build-lock-owner.ts';
import { buildLock, holding } from './build-lock.ts';

/**
 * The variable that keeps `ensureBuilt` from building, for the pretest step and the Vitest global setup alike: set by
 * the test that runs a nested Vitest on a stand-in package, whose bundle must stay as the case laid it out and whose
 * build would write into the real package. A run with it set builds nothing, and the bundled-bin tests stop on a bundle
 * that is not current (`tests/helpers/bundle-freshness.ts`); it is also the way to run the suites that need no bundle
 * where the build fails.
 */
export const NO_BUILD_VARIABLE = 'HARNESS_KIT_TEST_NO_BUILD';

/**
 * Runs `build` unless the bundle of the package at `root` is current for the given sources (`bundleProblem`: built, and
 * from the sources as they are now); tells whether it built. It is what the package's `pretest` steps and the Vitest
 * global setup run, so that `npm run test` never meets a bundle the bundled-bin tests stop on. It does nothing where
 * {@link NO_BUILD_VARIABLE} is true.
 *
 * Runs that start together build once: the check and the build run under the lock (`build-lock.ts`), whose token the
 * build inherits (`HeldLockToken`) and whose check that the lock is still its own the build runs just before its swap
 * (`HeldLockCheck`), and a run that waited for the lock checks again, finds the bundle the other built and builds
 * nothing.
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
      const token = yield* buildLock(root);

      const problem = yield* bundleProblem(root, sources);

      if (Option.isNone(problem)) {
        return false;
      }

      const path = yield* Path.Path;

      yield* holding(path.join(root, LOCK_FOLDER), token, build.pipe(Effect.provideService(HeldLockToken, Option.some(token))));

      return true;
    }),
  );
});
