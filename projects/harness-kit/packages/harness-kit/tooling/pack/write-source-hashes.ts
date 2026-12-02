import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, FileSystem, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from './source-hashes.ts';

/**
 * Writes the hashes of the sources `vp pack` just bundled beside the bundle (`npm run build` runs it after the pack),
 * so the bundled-bin tests can tell by content whether `dist/` is current.
 */
const writeSourceHashes = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(root);
  const hashes = yield* sourceHashes(root, sources);

  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
});

NodeRuntime.runMain(Effect.provide(writeSourceHashes, Layer.merge(NodeServices.layer, Digest.layerWebCrypto)));
