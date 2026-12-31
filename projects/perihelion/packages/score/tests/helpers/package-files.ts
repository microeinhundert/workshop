import { Effect, FileSystem, Path, Schema } from 'effect';

/**
 * Reads a text as JSON.
 */
export const parseJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The text of a file of this package, by its path from the package's folder.
 */
export const packageText = Effect.fnUntraced(function* (...parts: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', ...parts));
});

/**
 * The JSON of an example, by its file's name.
 */
export const exampleJson = Effect.fnUntraced(function* (name: string) {
  const text = yield* packageText('examples', name);

  return yield* parseJson(text);
});
