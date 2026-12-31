import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Arbitrary, Array, Function, Number, Predicate, Record, Result, Schema } from 'effect';

import { anyOf } from '#tests/helpers/any-of.ts';

/**
 * Whether a value is an object without a field.
 */
const isEmptyObject = (value: Schema.Json) => {
  if (!isJsonObject(value)) {
    return false;
  }

  return Record.isEmptyReadonlyRecord(value);
};

/**
 * The JSON of an entry without the empty objects and the huge numbers that a Score is refused for. An
 * angle has no limit in the client, and most random ones are so large that hardly any entry was left.
 */
const tidied = (value: Schema.Json): Schema.Json => {
  if (isJsonArray(value)) {
    return Array.map(value, tidied);
  }

  if (isJsonObject(value)) {
    return Record.filter(Record.map(value, tidied), Predicate.not(isEmptyObject));
  }

  if (Predicate.isNumber(value)) {
    return Number.clamp(value, {
      maximum: 36_000,
      minimum: -36_000,
    });
  }

  return value;
};

/**
 * Any entry of a command as a Score takes it, in the form it is read in.
 */
export const anyEntry = <Entry extends Schema.Json>(entry: Schema.Codec<Entry, unknown>): Arbitrary.Arbitrary<Entry> => {
  const encode = Schema.encodeResult(entry);
  const decode = Schema.decodeUnknownResult(entry);
  const readJson = Schema.decodeUnknownResult(Schema.Json);

  return Arbitrary.filterMap(anyOf(entry), (drawn) => {
    return Result.gen(function* () {
      const written = yield* encode(drawn);
      const json = yield* readJson(written);

      return yield* decode(tidied(json));
    }).pipe(Result.mapError(Function.constVoid));
  });
};
