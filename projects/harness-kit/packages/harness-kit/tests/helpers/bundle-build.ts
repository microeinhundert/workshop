import { NodeServices } from '@effect/platform-node';
import { runGlobalSetup } from '@microeinhundert/test-kit/shared/lib/global-setup.ts';
import { Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vite-plus/test/node';

import { kitBundledSources } from '#tooling/pack/bundle-config.ts';
import { ensureKitBuilt } from '#tooling/pack/ensure-built.ts';
import { runKitBuild } from '#tooling/pack/run-build.ts';

/**
 * Builds the project's package when its bundle is not current (`ensureKitBuilt`, which does nothing where
 * `HARNESS_KIT_TEST_NO_BUILD` is true, in which case the bundled-bin tests stop on it, `bundle-freshness.ts`).
 */
const builtBundle = Effect.fnUntraced(function* (project: TestProject) {
  const root = project.config.root;
  const sources = yield* kitBundledSources(root);

  yield* ensureKitBuilt(root, sources, runKitBuild(root));
});

/**
 * Vitest's global setup (`globalSetup` in the test settings, `tooling/test/test-settings.ts`), run before
 * `bundle-freshness.ts`: it builds a bundle that is missing or stale, as the package's `pretest` step does, so that
 * `npx vp test run <file>` needs no prior `npm run build`; a current bundle costs one comparison of hashes.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(builtBundle(project), Layer.merge(NodeServices.layer, Digest.layerWebCrypto));
};
