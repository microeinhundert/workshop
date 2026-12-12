import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { buildIfStale } from '@microeinhundert/bundle-freshness/shared/lib/build-if-stale.ts';
import { withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { BUNDLE } from './bundle-config.ts';

/**
 * The package's `pretest` step (`buildIfStale` of `@microeinhundert/bundle-freshness`): builds the bundle
 * (`npm run build`) when it is missing or built from other sources than the current ones, and does nothing when it is
 * current, so `npm run test` neither runs the bundled-bin tests against an old `dist/` nor rebuilds a current one (the
 * turbo `test` task builds first, and finds it current).
 */
const pretest = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* buildIfStale(BUNDLE, {
    build: {
      args: ['run', '-s', 'build'],
      command: 'npm',
    },
    name: 'workspace-checks',
    packageRoot,
  });
});

pretest.pipe(
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
