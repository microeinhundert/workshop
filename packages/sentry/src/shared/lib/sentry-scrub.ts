import { Array, Equal, Option, pipe, Predicate, Record, type Schema, Tuple } from 'effect';

import type { OwnWordsByField } from '#src/shared/lib/own-words.ts';
import { logAttribute } from '#src/shared/lib/sentry-log.ts';

/**
 * Replaces what may not leave the program in one text.
 */
export type SentryScrub = (text: string) => string;

/**
 * What a payload is scrubbed with, and what the program says of itself, which passes by it.
 */
export interface SentryScrubber {
  readonly ownWords: OwnWordsByField;
  readonly scrub: SentryScrub;
}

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
 * Whether an entry is what the program says of itself in that field: the very text, or the attribute of a log that
 * holds it. Whatever else stands in the field is no word of the program's.
 */
const isOwnWord = (ownWords: OwnWordsByField, key: string, entry: Schema.Json) => {
  return pipe(
    Record.get(ownWords, key),
    Option.exists(
      Array.some((word) => {
        return entry === word || Equal.equals(entry, logAttribute(word));
      }),
    ),
  );
};

/**
 * A JSON value with every text in it scrubbed, and with every key in it too below a field whose keys the program names.
 */
const scrubValue = (value: Schema.Json, scrubber: SentryScrubber, isNamedByProgram: boolean): Schema.Json => {
  if (Predicate.isString(value)) {
    return scrubber.scrub(value);
  }

  if (isJsonArray(value)) {
    return Array.map(value, (item) => {
      return scrubValue(item, scrubber, isNamedByProgram);
    });
  }

  if (isJsonObject(value)) {
    return Record.mapEntries(value, (entry, key) => {
      if (isOwnWord(scrubber.ownWords, key, entry)) {
        return Tuple.make(key, entry);
      }

      if (isNamedByProgram) {
        return Tuple.make(scrubber.scrub(key), scrubValue(entry, scrubber, true));
      }

      if (Array.contains(FIXED_BY_SENTRY, key)) {
        return Tuple.make(key, entry);
      }

      return Tuple.make(key, scrubValue(entry, scrubber, Array.contains(NAMED_BY_PROGRAM, key)));
    });
  }

  return value;
};

/**
 * A payload with every text in it scrubbed, and the keys the program named, but for what the program says of itself.
 */
export const scrubPayload = (payload: Schema.Json, scrubber: SentryScrubber) => {
  return scrubValue(payload, scrubber, false);
};
