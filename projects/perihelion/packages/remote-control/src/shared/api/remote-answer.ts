import { Effect, Schema, String } from 'effect';

import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';

/**
 * Decodes the text of a body as JSON.
 */
const decodeJsonText = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The JSON of an answer's body, none where the body is empty, as Remote Control leaves it for some answers. Fails with
 * `RemoteAnswerUnreadable` where the body is text but no JSON.
 */
export const answerBody = (text: string) => {
  if (String.isEmpty(String.trim(text))) {
    return Effect.succeedNone;
  }

  return decodeJsonText(text).pipe(
    Effect.asSome,
    Effect.mapError((error) => {
      return RemoteAnswerUnreadable.make({
        message: `Remote Control answered with a body that is no JSON: ${error.message}`,
      });
    }),
  );
};
