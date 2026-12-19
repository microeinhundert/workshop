import { Config, Effect, Option, Path, Predicate } from 'effect';

import { HeldLockToken, LOCK_FOLDER } from '#src/shared/lib/build-lock-owner.ts';
import { buildLock, holding } from '#src/shared/lib/build-lock.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * What `ensureBuilt` runs: the check of the bundle, which finds nothing wrong with a current one, the build and,
 * optionally, what says that the build starts and for what problem, run under the lock just before the build.
 */
export interface BuildSteps<ProblemFailure, ProblemServices, BuildFailure, BuildServices> {
  readonly announce?: (problem: string) => Effect.Effect<void, Config.ConfigError>;
  readonly build: Effect.Effect<unknown, BuildFailure, BuildServices>;
  readonly problem: Effect.Effect<Option.Option<string>, ProblemFailure, ProblemServices>;
}

/**
 * Runs `build` unless the bundle of the package at `root` is current (`problem` finds nothing wrong with it: built, and
 * from the sources as they are now); answers the problem it built for, or none when it built nothing. It is what a
 * package's `pretest` steps and the Vitest global setup run, so that `npm run test` never meets a bundle the
 * bundled-bin tests stop on. It does nothing where the variable the config names (`noBuildVariable`) is true: the one a
 * test sets that runs a nested Vitest on a stand-in package, whose bundle must stay as the case laid it out and whose
 * build would write into the real package, and the way to run the suites that need no bundle where the build fails.
 *
 * Runs that start together build once: the check and the build run under the lock (`build-lock.ts`), whose token the
 * build inherits (`HeldLockToken`) and whose check that the lock is still its own the build runs just before its swap
 * (`HeldLockCheck`), and a run that waited for the lock checks again, finds the bundle the other built and builds
 * nothing. Every kit's build takes the lock itself (`underBuildLock`) unless this run started it, so a build started by
 * hand (`npm run build`) never writes `dist/` beside a run's build.
 */
export const ensureBuilt = Effect.fn('ensureBuilt')(function* <ProblemFailure, ProblemServices, BuildFailure, BuildServices>(
  root: string,
  config: Pick<BundleConfig, 'noBuildVariable'>,
  steps: BuildSteps<ProblemFailure, ProblemServices, BuildFailure, BuildServices>,
) {
  const { build, problem } = steps;

  const leave = yield* Config.Boolean(config.noBuildVariable).pipe(Config.withDefault(false));

  if (leave) {
    return Option.none<string>();
  }

  const current = yield* Effect.map(problem, Option.isNone);

  if (current) {
    return Option.none<string>();
  }

  return yield* Effect.scoped(
    Effect.gen(function* () {
      const token = yield* buildLock(root);

      const rechecked = yield* problem;

      if (Option.isNone(rechecked)) {
        return rechecked;
      }

      if (Predicate.isNotUndefined(steps.announce)) {
        yield* steps.announce(rechecked.value);
      }

      const path = yield* Path.Path;

      yield* holding(path.join(root, LOCK_FOLDER), token, build.pipe(Effect.provideService(HeldLockToken, Option.some(token))));

      return rechecked;
    }),
  );
});
