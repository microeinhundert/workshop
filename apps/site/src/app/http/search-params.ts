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
 * Decodes a request URL's query with the given schema, failing with a validation error carrying the given message
 * when the query does not match it.
 */
export const decodeQuery = <Query extends Schema.Struct<Schema.Struct.Fields>>(schema: Query, message: string) => {
  const decode = Schema.decodeEffect(Schema.fromURLSearchParams(schema));

  return (url: URL) => {
    return decode(url.searchParams).pipe(
      Effect.mapError((cause) => {
        return ValidationError.make({
          cause,
          message,
        });
      }),
    );
  };
};
