import { Array, Effect, FileSystem, Path, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * The folder of the examples the pages embed, below the docs app.
 */
const EXAMPLES = 'examples';

/**
 * An example the pages embed: its file below `examples/`, its text and the JSON it holds.
 */
export interface JsonExample {
  readonly file: string;
  readonly json: Schema.Json;
  readonly text: string;
}

/**
 * Reads the JSON of an example.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Every JSON example of a folder below `examples/`, or of all of them.
 */
export const jsonExamples = Effect.fn('jsonExamples')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.join(EXAMPLES, folder);

  const files = yield* fileSystem.readDirectory(root, {
    recursive: true,
  });

  return yield* Effect.forEach(
    Array.filter(files, String.endsWith('.json')),
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(path.join(root, file));
      const json = yield* decodeJson(text);

      const example: JsonExample = {
        file: path.join(folder, file),
        json,
        text,
      };

      return example;
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * A call of a function of the stage actor as an example writes it, whole or as the landing page's demo does.
 */
export const StageCall = Schema.Struct({
  functionName: Schema.String,
  parameters: Schema.Struct({
    Command: Schema.optionalKey(Schema.Json),
  }),
});

/**
 * A call an example holds, with the file it is from.
 */
export interface ExampleCall {
  readonly call: typeof StageCall.Type;
  readonly file: string;
}

/**
 * Whether a value is a call.
 */
const isStageCall = Schema.is(StageCall);

/**
 * Whether a value is a list.
 */
const isJsonArray = (json: Schema.Json): json is Schema.JsonArray => {
  return Array.isArray(json);
};

/**
 * Whether a value is an object, not a list.
 */
export const isJsonObject = (json: Schema.Json): json is Schema.JsonObject => {
  return Predicate.isObject(json) && !isJsonArray(json);
};

/**
 * The members of a list or an object, none for a plain value.
 */
const membersOf = (json: Schema.Json): readonly Schema.Json[] => {
  if (isJsonArray(json)) {
    return json;
  }

  if (isJsonObject(json)) {
    return Record.values(json);
  }

  return [];
};

/**
 * Every call an example holds, however deep: a request is one, the landing page's demo a list of them, and a WebSocket
 * message carries one as its body.
 */
export const callsIn = (json: Schema.Json): readonly (typeof StageCall.Type)[] => {
  if (isStageCall(json)) {
    return [json];
  }

  return Array.flatMap(membersOf(json), callsIn);
};

/**
 * Every name an example writes as a key.
 */
export const keysIn = (json: Schema.Json): readonly string[] => {
  const own = isJsonObject(json) ? Record.toEntries(json) : [];

  return [
    ...Array.map(own, ([key]) => {
      return key;
    }),
    ...Array.flatMap(membersOf(json), keysIn),
  ];
};

/**
 * Text without its white space, so a recorded answer and an example of it compare however each is laid out.
 */
export const compacted = (text: string) => {
  return pipe(text, String.replaceAll(/\s+/gu, ''));
};
