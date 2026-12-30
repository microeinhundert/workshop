import { Effect, FileSystem, Path, Schema } from 'effect';

/**
 * Removes a file or a folder an engine run wrote its results to; passes where there is none.
 */
export const clearEngineOutput = Effect.fn('clearEngineOutput')(function* (output: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(output, {
    force: true,
    recursive: true,
  });
});

/**
 * A reader of the JSON file an engine run writes under a name into its output folder, decoded with a schema; a
 * byte-order mark before the JSON, which the engine writes, is dropped by the read. The reader fails with the
 * platform's error where there is no file, and with the schema's where it does not decode.
 */
export const engineOutputReader = <Value, Encoded>(file: string, schema: Schema.Codec<Value, Encoded>) => {
  const decode = Schema.decodeEffect(Schema.fromJsonString(schema));

  return Effect.fn('readEngineOutput')(function* (folder: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* fileSystem.readFileString(path.join(folder, file));

    return yield* decode(text);
  });
};
