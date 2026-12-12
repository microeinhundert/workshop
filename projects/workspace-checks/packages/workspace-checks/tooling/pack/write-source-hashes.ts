import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, FileSystem, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from './source-hashes.ts';

/**
 * The second step of `npm run build`, after `vp pack`: writes the hashes of the sources the pack just bundled beside
 * the bundle (`dist/sources.sha256`), so the `pretest` step and the bundled-bin tests can tell by content whether
 * `dist/` is current (`tests/helpers/bundle-freshness.ts`).
 */
const writeSourceHashes = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(packageRoot);
  const hashes = yield* sourceHashes(packageRoot, sources);

  yield* fileSystem.writeFileString(path.join(packageRoot, SOURCE_HASHES_FILE), hashes);
});

writeSourceHashes.pipe(
  withFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
