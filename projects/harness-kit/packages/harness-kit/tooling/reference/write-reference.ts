import { NodeRuntime } from '@effect/platform-node';
import { Effect, FileSystem, Path } from 'effect';

import { encodeIndentedJson } from '#src/shared/model/protocol-schema.ts';

import { REFERENCE_LAYER } from './reference-layer.ts';
import { referenceModel } from './reference-model.ts';

/**
 * Where the reference goes, relative to the package: beside the bundle, which the docs site reads it from.
 */
export const REFERENCE_FILE = 'dist/reference.json';

/**
 * Writes the reference the docs site's reference pages are generated from into `dist/reference.json` (`npm run build`
 * runs it after the pack). It runs the kit's source, never the bundle, so it adds nothing to the bin.
 */
const writeReference = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const reference = yield* referenceModel;
  const text = yield* encodeIndentedJson(reference);

  yield* fileSystem.writeFileString(path.join(import.meta.dirname, '..', '..', REFERENCE_FILE), `${text}\n`);
});

NodeRuntime.runMain(Effect.provide(writeReference, REFERENCE_LAYER));
