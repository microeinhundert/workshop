import { Effect, Schema, String } from 'effect';

/**
 * Reads one envelope line as JSON.
 */
const decodeLine = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The lines of an encoded envelope, each parsed as JSON.
 */
export const linesOf = (envelope: string) => {
  return Effect.forEach(
    String.split(envelope, '\n'),
    (line) => {
      return decodeLine(line);
    },
    {
      concurrency: 1,
    },
  );
};
