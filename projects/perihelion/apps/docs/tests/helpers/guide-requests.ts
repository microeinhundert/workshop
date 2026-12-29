import { contentPages } from '@microeinhundert/docs/testing';
import { Array, Effect, FileSystem, Option, pipe, Schema, String } from 'effect';

import { REFERENCE_FOLDER } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The guides, every page but the generated reference.
 */
export const guides = contentPages((file) => {
  return !pipe(file, String.startsWith(`${REFERENCE_FOLDER}/`));
});

/**
 * Reads the JSON of an example.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The request a JSON example holds.
 */
export const requestOf = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`examples/${file}`);

  return yield* decodeJson(text);
});

/**
 * The function a request calls, none for the read of a property.
 */
const decodeCall = Schema.decodeUnknownOption(
  Schema.Struct({
    functionName: Schema.String,
  }),
);

/**
 * The function a request calls, by its name; none for the read of a property.
 */
const calledFunction = (body: Schema.Json) => {
  return Option.map(decodeCall(body), ({ functionName }) => {
    return functionName;
  });
};

/**
 * The bodies a program sent beside the request a page shows, the questions it asks of its own left out: those calls of
 * the functions named that the shown request does not make itself.
 */
export const withoutQuestions = (questions: readonly string[]) => {
  return (bodies: readonly Schema.Json[], shown: Schema.Json) => {
    const shownCall = calledFunction(shown);

    return Array.filter(bodies, (body) => {
      return !Option.exists(calledFunction(body), (functionName) => {
        return Array.contains(questions, functionName) && !Option.contains(shownCall, functionName);
      });
    });
  };
};
