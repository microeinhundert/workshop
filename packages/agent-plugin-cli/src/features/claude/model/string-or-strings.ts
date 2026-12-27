import { Array, Option, pipe, Predicate, type Schema } from 'effect';

import { arrayOf } from '#src/shared/model/json-value.ts';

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
