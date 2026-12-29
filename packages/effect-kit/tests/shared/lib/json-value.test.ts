import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Record, type Schema } from 'effect';

import { isJsonArray, isJsonObject } from '#src/shared/lib/json-value.ts';

/**
 * A value of each kind JSON has, and the `undefined` a key that is not there reads as.
 */
const VALUES: readonly (Schema.Json | undefined)[] = [
  [],
  ['one', 1],
  {},
  {
    list: [1],
  },
  '[]',
  0,
  true,
  null,
  undefined,
];

/**
 * A value that is neither an array nor an object. Its type is checked with the package:
 * a guard that left the readonly array in what remains would not compile here.
 */
const plainOf = (value: Schema.Json | undefined): Option.Option<boolean | null | number | string | undefined> => {
  if (isJsonArray(value) || isJsonObject(value)) {
    return Option.none();
  }

  return Option.some(value);
};

/**
 * What a value holds under the key `list`; its type is checked with the package, as that of {@link plainOf} is.
 */
const listOf = (value: Schema.Json | undefined): Option.Option<Schema.Json> => {
  return Option.flatMap(Option.liftPredicate(value, isJsonObject), (object) => {
    return Record.get(object, 'list');
  });
};

describe('JSON values', () => {
  it('tells an array from every other value', () => {
    assert.deepStrictEqual(Array.filter(VALUES, isJsonArray), [[], ['one', 1]]);
  });

  it('tells an object from an array, null and every other value', () => {
    assert.deepStrictEqual(Array.filter(VALUES, isJsonObject), [
      {},
      {
        list: [1],
      },
    ]);
  });

  it('leaves the plain values', () => {
    assert.deepStrictEqual(Array.getSomes(Array.map(VALUES, plainOf)), ['[]', 0, true, null, undefined]);
  });

  it('gives an object the Record module reads by key', () => {
    assert.deepStrictEqual(Array.getSomes(Array.map(VALUES, listOf)), [[1]]);
  });
});
