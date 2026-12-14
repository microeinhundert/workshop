import { Effect, FileSystem, Path } from 'effect';

import { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * Writes the hashes of a kit's sources, as they are when it runs, beside the bundle in the given folder, so the
 * bundled-bin tests can tell by content whether `dist/` is current. A build that calls it after its pack records a
 * source edited during the pack as bundled, though the bundle holds the older text: `withRecordedSources` reads the
 * hashes before the step instead, and a build uses that.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (packageRoot: string, folder: string, config: BundleConfig) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sources = yield* bundledSources(packageRoot, config);
  const hashes = yield* sourceHashes(packageRoot, sources);

  yield* fileSystem.writeFileString(path.join(folder, path.basename(SOURCE_HASHES_FILE)), hashes);
});
