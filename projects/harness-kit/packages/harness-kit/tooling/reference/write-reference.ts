import { Effect, FileSystem, Path } from 'effect';

import { encodeIndentedJson } from '#src/shared/model/protocol-schema.ts';

import { referenceModel } from './reference-model.ts';

/**
 * Where the reference goes, relative to the package: beside the bundle, which the docs site reads it from.
 */
export const REFERENCE_FILE = 'dist/reference.json';

/**
 * Writes the reference the docs site's reference pages are generated from beside the bundle in the given folder, which
 * becomes `dist/reference.json` (`npm run build` runs it after the pack, `build.ts`). It runs the kit's source, never
 * the bundle, so it adds nothing to the bin; its services are `REFERENCE_LAYER`.
 */
export const writeReference = Effect.fn('writeReference')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const reference = yield* referenceModel;
  const text = yield* encodeIndentedJson(reference);

  yield* fileSystem.writeFileString(path.join(folder, path.basename(REFERENCE_FILE)), `${text}\n`);
});
