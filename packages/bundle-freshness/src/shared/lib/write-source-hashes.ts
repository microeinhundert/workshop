import { Effect, FileSystem, Path } from 'effect';

import { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * Writes the hashes of the sources `vp pack` just bundled beside the bundle in the given folder (`npm run build` runs
 * it after the pack), so the bundled-bin tests can tell by content whether `dist/` is current.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (packageRoot: string, folder: string, config: BundleConfig) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sources = yield* bundledSources(packageRoot, config);
  const hashes = yield* sourceHashes(packageRoot, sources);

  yield* fileSystem.writeFileString(path.join(folder, path.basename(SOURCE_HASHES_FILE)), hashes);
});
