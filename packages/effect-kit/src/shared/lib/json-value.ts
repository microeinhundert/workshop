import { Array, Predicate, type Schema } from 'effect';

/**
 * A JSON object, as the `Record` module reads one: its functions that take a key refuse the `Schema.JsonObject`
 * interface. `Option.liftPredicate` and `Option.filter` give this type; an `if` narrows a `Schema.Json` to its own
 * member, the interface.
 */
type JsonRecord = {
  readonly [Key in string]: Schema.Json;
};

/**
 * Whether a JSON value is an array. `Array.isArray` called without a type argument narrows to a mutable array, so the
 * readonly `Schema.JsonArray` stays in what is left where it answers no; this names the type.
 */
export const isJsonArray = (value: Schema.Json | undefined): value is Schema.JsonArray => {
  return Array.isArray(value);
};

/**
 * Whether a JSON value is an object, not an array or `null`. `Predicate.isObject` alone narrows it to a record of
 * unknown values.
 */
export const isJsonObject = (value: Schema.Json | undefined): value is JsonRecord => {
  return Predicate.isObject(value);
};
