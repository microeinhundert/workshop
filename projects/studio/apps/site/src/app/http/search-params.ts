import { Effect, Option, Schema, String } from 'effect';
import { Url, UrlParams } from 'effect/http';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A query parameter's first value, treating an empty value like an absent one.
 */
export const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(UrlParams.getFirst(Url.urlParams(url), name), String.isNonEmpty);
};

/**
 * The encoded form a query schema reads: each parameter as its value, or as all of its values when it is repeated.
 */
type QueryParameters = {
  readonly [Key in string]: readonly string[] | string | undefined;
};

/**
 * Decodes a request URL's query with the given schema, failing with a validation error carrying the given message
 * when the query does not match it. Keys are read literally, so a parameter the schema does not name, bracketed or
 * not, is ignored.
 */
export const decodeQuery = <Query, Encoded extends QueryParameters>(schema: Schema.ConstraintCodec<Query, Encoded, never, unknown>, message: string) => {
  const decode = Schema.decodeEffect(Schema.RecordFromUrlParams.pipe(Schema.decodeTo(schema)));

  return (url: URL) => {
    return decode(Url.urlParams(url)).pipe(
      Effect.mapError((cause) => {
        return ValidationError.make({
          cause,
          message,
        });
      }),
    );
  };
};
