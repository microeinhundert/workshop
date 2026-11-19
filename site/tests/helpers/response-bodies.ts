import { Effect, Schema } from 'effect';

/**
 * Text of a Studio response body.
 */
export const responseText = (response: Response) => {
  return Effect.promise(() => {
    return response.text();
  });
};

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
