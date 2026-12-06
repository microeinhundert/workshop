import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { withBuildDebug } from './build-debug.ts';
import { ensureBuilt } from './ensure-built.ts';
import { runBuild } from './run-build.ts';
import { bundledSources } from './source-hashes.ts';

/**
 * The package's `pretest` step: builds the bundle (`npm run build`) when it is missing or built from other sources than
 * the current ones, and does nothing when it is current, so `npm run test` neither fails on a stale `dist/` nor
 * rebuilds a current one (the turbo `test` task builds first, and finds it current).
 */
const buildIfStale = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(packageRoot);

  yield* ensureBuilt(packageRoot, sources, runBuild(packageRoot));
});

buildIfStale.pipe(withBuildDebug, Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
