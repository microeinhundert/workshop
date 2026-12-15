import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect, Layer, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { ensureStaged, stagedPackage } from '#tests/helpers/staged-package.ts';

/**
 * Services whose environment switches the stand-in package's build off.
 */
const NO_BUILD_SERVICES = Layer.mergeAll(
  NodeServices.layer,
  Digest.layerWebCrypto,
  ConfigProvider.layer(
    ConfigProvider.fromEnv({
      env: {
        BUNDLE_FRESHNESS_TEST_NO_BUILD: 'true',
      },
    }),
  ),
);

layer(NO_BUILD_SERVICES, {
  excludeTestServices: true,
})('A build switched off by its no-build variable', (it) => {
  it.effect('leaves a stale bundle as it is and runs no build', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const built = yield* ensureStaged(root, build);
      const runs = yield* Ref.get(builds);

      assert.isFalse(built);
      assert.strictEqual(runs, 0);
    });
  });
});
