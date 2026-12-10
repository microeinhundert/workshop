import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Console, Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { withBuildDebug } from './build-debug.ts';
import { ensureBuilt } from './ensure-built.ts';
import { withBuildFailureReport } from './pack-failures.ts';
import { runBuild } from './run-build.ts';
import { bundledSources } from './source-hashes.ts';

/**
 * The package's `pretest` step: builds the bundle (`npm run build`) when it is missing or built from other sources than
 * the current ones, and does nothing when it is current, so `npm run test` neither fails on a stale `dist/` nor
 * rebuilds a current one (the turbo `test` task builds first, and finds it current). A rebuild's output is collected,
 * not written, so that it does not bury the test results below it: one line says it ran, and a failure carries the
 * output.
 */
const buildIfStale = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(packageRoot);

  const built = yield* ensureBuilt(packageRoot, sources, runBuild(packageRoot, 'capture'));

  if (built) {
    yield* Console.log('harness-kit: the bundle was stale and is rebuilt (`npm run build` shows the build output)');
  }
});

buildIfStale.pipe(
  withBuildDebug,
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
