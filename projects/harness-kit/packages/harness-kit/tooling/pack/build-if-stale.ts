import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { buildIfStale } from '@microeinhundert/bundle-freshness/shared/lib/build-if-stale.ts';
import { withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { buildFilesDepartureProblem } from '#tests/helpers/bundle-freshness.ts';

import { withBuildDebug } from './build-debug.ts';
import { BUNDLE } from './bundle-config.ts';

/**
 * The package's `pretest` step (`buildIfStale` of `@microeinhundert/bundle-freshness`): builds the bundle
 * (`npm run build`) when it is missing or built from other sources than the current ones, and does nothing when it is
 * current.
 */
const pretest = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* buildIfStale(BUNDLE, {
    build: {
      args: ['tooling/pack/build.ts'],
      command: 'node',
    },
    further: buildFilesDepartureProblem,
    name: 'harness-kit',
    packageRoot,
  });
});

pretest.pipe(
  withBuildDebug,
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
