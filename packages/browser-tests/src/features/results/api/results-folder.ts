import { Array, Effect, FileSystem, Path, Schema } from 'effect';

import { type Manifest, MANIFEST_FILE, ManifestFileSchema } from '#src/features/results/model/manifest.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Writes a manifest as the text of its file.
 */
const encodeManifest = Schema.encodeEffect(ManifestFileSchema);

/**
 * Reads a manifest from the text of its file.
 */
const decodeManifest = Schema.decodeEffect(ManifestFileSchema);

/**
 * Whether a folder may be emptied for a run: it is missing or empty, or a run wrote it and left its manifest.
 */
const isResultsFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return true;
  }

  const entries = yield* fileSystem.readDirectory(folder);

  return Array.isReadonlyArrayEmpty(entries) || Array.contains(entries, MANIFEST_FILE);
});

/**
 * Empties the results folder, creating it when it is missing, so it holds only what this run writes. A folder that
 * holds files but no manifest is refused and left as it is: `--results` must never empty a folder no run wrote.
 */
export const prepareResultsFolder = Effect.fn('prepareResultsFolder')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const emptiable = yield* isResultsFolder(folder);

  if (!emptiable) {
    return yield* ToolFailed.make({
      message: `${folder} holds files but no ${MANIFEST_FILE}, so no run wrote it; name an empty folder or one a run wrote.`,
      output: '',
    });
  }

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });

  return yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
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

/**
 * Reads the manifest of a results folder; a folder without a valid manifest is not one a run wrote.
 */
export const readManifest = Effect.fn('readManifest')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, MANIFEST_FILE);

  return yield* Effect.flatMap(fileSystem.readFileString(file), decodeManifest).pipe(
    Effect.mapError((cause) => {
      return ToolFailed.make({
        message: `${file} is not a manifest the run command wrote.`,
        output: cause.message,
      });
    }),
  );
});
