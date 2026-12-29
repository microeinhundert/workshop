import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { STAGE_OBJECT_PATH } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Option, pipe, Result, Schema, String, Struct } from 'effect';

import { includedExamples } from '#tests/helpers/example-tabs.ts';
import { encodeParameters, type JsonExample, jsonExamples, REFUSED_FOLDER, sessionText, StageCall } from '#tests/helpers/examples.ts';
import { guides, requestOf } from '#tests/helpers/guide-requests.ts';

/**
 * The file of the answer to a refused request.
 */
const refusalFile = (file: string) => {
  return pipe(file, String.replace(REFUSED_FOLDER, 'answers/refused-'));
};

/**
 * A whole request the stage refuses. The session records its function
 * and its parameters alone, so the members around them are held here.
 */
const RefusedRequest = StageCall.mapFields(
  Struct.assign({
    generateTransaction: Schema.Literal(false),
    objectPath: Schema.Literal(STAGE_OBJECT_PATH),
  }),
);

/**
 * Reads a refused request, and fails on a key the stage was not sent.
 */
const decodeRefusedRequest = Schema.decodeUnknownEffect(RefusedRequest, {
  onExcessProperty: 'error',
});

/**
 * Writes an answer as the session does, on one line.
 */
const encodeAnswer = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * How the session records a request the stage refused: the request, and on the next line the answer it got.
 */
const recordedRefusal = Effect.fnUntraced(function* (example: JsonExample) {
  const { functionName, parameters } = yield* decodeRefusedRequest(example.json);
  const request = yield* encodeParameters(parameters);
  const answer = yield* Effect.flatMap(requestOf(refusalFile(example.file)), encodeAnswer);

  return `${functionName} ${request}\n→ 403 ${answer}`;
});

/**
 * The refused requests a page shows, each with the example that follows it on the page.
 */
const shownRefusals = (text: string) => {
  const files = includedExamples(text);

  return Array.filterMap(files, (file, index) => {
    if (!pipe(file, String.startsWith(REFUSED_FOLDER))) {
      return Result.failVoid;
    }

    return Result.succeed({
      file,
      next: Array.get(files, index + 1),
    });
  });
};

layer(NodeServices.layer)('The refused requests the pages show', (it) => {
  it.effect('stand on a page, each with its own answer right below it', () => {
    return Effect.gen(function* () {
      const pages = yield* guides;
      const refused = yield* jsonExamples(REFUSED_FOLDER);

      const shown = Array.flatMap(pages, ({ text }) => {
        return shownRefusals(text);
      });

      const unanswered = Array.filter(shown, ({ file, next }) => {
        return !Option.contains(next, refusalFile(file));
      });

      const shownFiles = Array.map(shown, ({ file }) => {
        return file;
      });

      assert.deepStrictEqual(unanswered, []);
      assert.sameMembers(
        Array.dedupe(shownFiles),
        Array.map(refused, ({ file }) => {
          return file;
        }),
      );
    });
  });

  it.effect('were sent to a running stage, which gave the answer held for each', () => {
    return Effect.gen(function* () {
      const session = yield* sessionText;
      const refused = yield* jsonExamples(REFUSED_FOLDER);

      const refusals = yield* Effect.forEach(refused, recordedRefusal, {
        concurrency: 1,
      });

      const unrecorded = Array.filter(refusals, (refusal) => {
        return !pipe(session, String.includes(refusal));
      });

      assert.isAbove(refused.length, 10);
      assert.deepStrictEqual(unrecorded, []);
    });
  });
});
