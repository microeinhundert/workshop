import { Effect, FileSystem, Path, Schema } from 'effect';

import { type Manifest, MANIFEST_FILE, ManifestFileSchema } from '#src/results/manifest.ts';

/**
 * Writes a manifest as the text of its file.
 */
const encodeManifest = Schema.encodeEffect(ManifestFileSchema);

/**
 * Empties the results folder, creating it when it is missing, so it holds only what this run writes.
 */
export const prepareResultsFolder = Effect.fn('prepareResultsFolder')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, { force: true, recursive: true });
  yield* fileSystem.makeDirectory(folder, { recursive: true });
});

/**
 * Writes the manifest into the results folder.
 */
export const writeManifest = Effect.fn('writeManifest')(function* (folder: string, manifest: Manifest) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* encodeManifest(manifest);

  yield* fileSystem.writeFileString(path.join(folder, MANIFEST_FILE), text);
});
