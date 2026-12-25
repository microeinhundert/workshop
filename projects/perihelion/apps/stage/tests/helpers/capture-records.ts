import { Effect, FileSystem, Path, Schema } from 'effect';

/**
 * A capture's record as the stage leaves it, read back.
 */
const decodeRecord = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * Reads back the record a capture of the name left beside its frame in the project.
 */
export const recordOf = Effect.fnUntraced(function* (project: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(project, 'Saved/Agent', `${name}.json`));

  return yield* decodeRecord(text);
});
