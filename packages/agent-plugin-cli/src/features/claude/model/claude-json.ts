import { Array, Function, Match, Option, pipe, Predicate, Record, Schema } from 'effect';

import { valueAs } from '#src/shared/model/json-shape.ts';

/**
 * The value of a JSON string, else none.
 */
export const stringOf = valueAs(Schema.String);

/**
 * The value of a JSON object, else none.
 */
export const objectOf = valueAs(Schema.JsonObject);

/**
 * The value of a JSON array, else none.
 */
export const arrayOf = valueAs(Schema.Array(Schema.Json));

/**
 * Whether a JSON value is a string or an array of strings, the form Claude Code takes a list of names or paths in.
 */
export const isStringOrStrings = (value: Schema.Json) => {
  if (Predicate.isString(value)) {
    return true;
  }

  return pipe(
    arrayOf(value),
    Option.exists((items) => {
      return Array.every(items, Predicate.isString);
    }),
  );
};

/**
 * The name JSON gives a value's type, for messages such as "got number".
 */
export const typeName = (value: Schema.Json) => {
  if (Predicate.isNull(value)) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return 'array';
  }

  return Match.value(value).pipe(
    Match.when(Predicate.isString, Function.constant('string')),
    Match.when(Predicate.isNumber, Function.constant('number')),
    Match.when(Predicate.isBoolean, Function.constant('boolean')),
    // `Schema.Json` has no other leaf, so what is left is an object; `Match.exhaustive` cannot see that, since the
    // matcher never removes the readonly `JsonArray` from its remaining type.
    Match.orElse(Function.constant('object')),
  );
};

/**
 * The entries of a JSON object.
 */
export const entriesOf = (object: Schema.JsonObject): readonly (readonly [string, Schema.Json])[] => {
  return Record.toEntries(object);
};
