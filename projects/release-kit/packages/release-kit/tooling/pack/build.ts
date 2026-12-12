import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { buildBundle } from '@microeinhundert/bundle-freshness/shared/lib/build-bundle.ts';
import { pack } from '@microeinhundert/bundle-freshness/shared/lib/pack.ts';
import { withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { BUNDLE } from './bundle-config.ts';

/**
 * The package's build (`npm run build`): `vp pack` and the hashes of the bundled sources (`dist/sources.sha256`, which
 * tell the `pretest` step and the bundled-bin tests by content whether `dist/` is current), written into a folder of
 * their own that replaces `dist/` once both have passed, under the build lock (`buildBundle` of
 * `@microeinhundert/bundle-freshness`).
 */
const build = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* buildBundle(packageRoot, BUNDLE, pack);
});

build.pipe(
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
