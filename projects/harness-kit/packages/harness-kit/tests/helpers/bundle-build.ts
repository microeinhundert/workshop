import { NodeServices } from '@effect/platform-node';
import { Config, Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vitest/node';

import { runGlobalSetup } from '#tests/helpers/global-setup.ts';
import { ensureBuilt } from '#tooling/pack/ensure-built.ts';
import { runBuild } from '#tooling/pack/run-build.ts';
import { bundledSources } from '#tooling/pack/source-hashes.ts';

/**
 * The variable that keeps the global setup from building: set by the test that runs a nested Vitest on a stand-in
 * package, whose bundle must stay as the case laid it out and whose build would write into the real package.
 */
export const NO_BUILD_VARIABLE = 'HARNESS_KIT_TEST_NO_BUILD';

/**
 * Builds the bundle of the package at `root` when it is missing or built from other sources than the current ones
 * (`ensureBuilt`), unless told to leave it, in which case the bundled-bin tests stop on it (`bundle-freshness.ts`).
 */
export const builtForTests = Effect.fn('builtForTests')(function* <Failure, Services>(root: string, sources: readonly string[], plan: { readonly build: Effect.Effect<unknown, Failure, Services>; readonly leave: boolean }) {
  if (plan.leave) {
    return false;
  }

  return yield* ensureBuilt(root, sources, plan.build);
});

/**
 * Builds the project's package when its bundle is not current.
 */
const builtBundle = Effect.fnUntraced(function* (project: TestProject) {
  const root = project.config.root;
  const leave = yield* Config.Boolean(NO_BUILD_VARIABLE).pipe(Config.withDefault(false));
  const sources = yield* bundledSources(root);

  yield* builtForTests(root, sources, {
    build: runBuild(root),
    leave,
  });
});

/**
 * Vitest's global setup (`globalSetup` in the test settings), run before `bundle-freshness.ts`: it builds a bundle that
 * is missing or stale, as the package's `pretest` step does, so that `npx vp test run <file>` needs no prior
 * `npm run build`; a current bundle costs one comparison of hashes.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(builtBundle(project), Layer.merge(NodeServices.layer, Digest.layerWebCrypto));
};
