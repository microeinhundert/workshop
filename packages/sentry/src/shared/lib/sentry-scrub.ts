import { Array, Predicate, Record, type Schema, Tuple } from 'effect';

/**
 * Replaces what may not leave the program in one text.
 */
export type SentryScrub = (text: string) => string;

/**
 * The fields of a payload below which the program names the keys, so that they are scrubbed too. Every other key is a
 * field Sentry reads by its name.
 */
const NAMED_BY_PROGRAM: readonly string[] = ['attributes', 'contexts', 'data', 'extra', 'tags'];

/**
 * The fields whose texts are ids and words Sentry reads an event by, never the program's own: an event that lost its
 * level to a scrub would be refused.
 */
const FIXED_BY_SENTRY: readonly string[] = ['event_id', 'level', 'parent_span_id', 'platform', 'span_id', 'status', 'trace_id'];

/**
 * Whether a JSON value is an array.
 */
const isJsonArray = (value: Schema.Json): value is Schema.JsonArray => {
  return Array.isArray(value);
};

/**
 * Whether a JSON value is an object.
 */
const isJsonObject = (value: Schema.Json): value is Schema.JsonObject => {
  return Predicate.isObject(value) && !isJsonArray(value);
};

/**
 * A JSON value with every text in it scrubbed, and with every key in it too below a field whose keys the program names.
 */
const scrubValue = (value: Schema.Json, scrub: SentryScrub, isNamedByProgram: boolean): Schema.Json => {
  if (Predicate.isString(value)) {
    return scrub(value);
  }

  if (isJsonArray(value)) {
    return Array.map(value, (item) => {
      return scrubValue(item, scrub, isNamedByProgram);
    });
  }

  if (isJsonObject(value)) {
    return Record.mapEntries(value, (entry, key) => {
      if (isNamedByProgram) {
        return Tuple.make(scrub(key), scrubValue(entry, scrub, true));
      }

      if (Array.contains(FIXED_BY_SENTRY, key)) {
        return Tuple.make(key, entry);
      }

      return Tuple.make(key, scrubValue(entry, scrub, Array.contains(NAMED_BY_PROGRAM, key)));
    });
  }

  return value;
};

/**
 * A payload with every text in it scrubbed, and the keys the program named.
 */
export const scrubPayload = (payload: Schema.Json, scrub: SentryScrub) => {
  return scrubValue(payload, scrub, false);
};
