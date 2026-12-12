import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { writeSourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/write-source-hashes.ts';
import { withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { BUNDLE } from './bundle-config.ts';

/**
 * The second step of `npm run build`, after `vp pack`: writes the hashes of the sources the pack just bundled beside
 * the bundle (`dist/sources.sha256`), so the `pretest` step and the bundled-bin tests can tell by content whether
 * `dist/` is current (`tests/helpers/bundle-freshness.ts`).
 */
const write = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* writeSourceHashes(packageRoot, path.join(packageRoot, 'dist'), BUNDLE);
});

write.pipe(
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
