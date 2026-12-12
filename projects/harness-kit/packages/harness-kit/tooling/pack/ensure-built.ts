import { ensureBuilt } from '@microeinhundert/bundle-freshness';
import { Effect, Option } from 'effect';

import { BUNDLE } from './bundle-config.ts';
import { kitBundleProblem } from './bundle-problem.ts';

/**
 * Runs `build` unless the kit's bundle at `root` is current for the given sources (`kitBundleProblem`); tells whether
 * it built. The pretest step and the Vitest global setup run it (`ensureBuilt` of `@microeinhundert/bundle-freshness`,
 * which says how runs that start together build once).
 */
export const ensureKitBuilt = <Failure, Services>(root: string, sources: readonly string[], build: Effect.Effect<unknown, Failure, Services>) => {
  return Effect.map(
    ensureBuilt(root, BUNDLE, {
      build,
      problem: kitBundleProblem(root, sources),
    }),
    Option.isSome,
  );
};
