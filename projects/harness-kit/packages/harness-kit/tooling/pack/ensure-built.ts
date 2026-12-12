import { ensureBuilt as ensureBuiltOf } from '@microeinhundert/bundle-freshness/shared/lib/ensure-built.ts';
import type { Effect } from 'effect';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

import { BUNDLE } from './bundle-config.ts';

/**
 * Runs `build` unless the kit's bundle at `root` is current for the given sources (`bundleProblem`); tells whether it
 * built. The pretest step and the Vitest global setup run it (`ensureBuilt` of `@microeinhundert/bundle-freshness`,
 * which says how runs that start together build once).
 */
export const ensureBuilt = <Failure, Services>(root: string, sources: readonly string[], build: Effect.Effect<unknown, Failure, Services>) => {
  return ensureBuiltOf(root, BUNDLE, {
    build,
    problem: bundleProblem(root, sources),
  });
};
