import { Effect, Option } from 'effect';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

/**
 * Runs `build` unless the bundle of the package at `root` is current for the given sources (`bundleProblem`: built, and
 * from the sources as they are now); tells whether it built. It is what the package's `pretest` steps run, so that
 * `npm run test` never meets a bundle the bundled-bin tests stop on.
 */
export const ensureBuilt = Effect.fn('ensureBuilt')(function* <Failure, Services>(root: string, sources: readonly string[], build: Effect.Effect<unknown, Failure, Services>) {
  const problem = yield* bundleProblem(root, sources);

  if (Option.isNone(problem)) {
    return false;
  }

  yield* build;

  return true;
});
