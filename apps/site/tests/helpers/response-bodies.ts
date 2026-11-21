import { Effect, Schema } from 'effect';

import { ErrorBodySchema } from '#src/app/http/error-responses.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Text of a Studio response body.
 */
export const responseText = (response: Response) => {
  return Effect.promise(() => {
    return response.text();
  });
};

/**
 * HTML of a Studio page, the library unless another path is given.
 */
export const html = Effect.fn('html')(function* (fixture: Studio, path?: string) {
  const response = yield* fixture.get(path ?? '/generations');

  return yield* responseText(response);
});

/**
 * Bytes of a Studio response body.
 */
export const responseBytes = (response: Response) => {
  return Effect.map(
    Effect.promise(() => {
      return response.arrayBuffer();
    }),
    (buffer) => {
      return new Uint8Array(buffer);
    },
  );
};

/**
 * JSON body of a Studio response, decoded through the schema of its wire shape.
 */
export const responseJson = Effect.fn('responseJson')(function* <Body, Encoded>(response: Response, schema: Schema.Codec<Body, Encoded>) {
  const text = yield* responseText(response);

  return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(text);
});

/**
 * Status and JSON error body of a failed Studio response, the body decoded through its wire schema.
 */
export const errorAnswer = Effect.fn('errorAnswer')(function* (response: Response) {
  return {
    body: yield* responseJson(response, ErrorBodySchema),
    status: response.status,
  };
});
