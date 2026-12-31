import { assert, describe, it } from '@effect/vitest';
import { Arbitrary, Array, Effect, Schema, String } from 'effect';

import { scanJson } from '#src/shared/model/scan-json.ts';

/**
 * The rule in the message about a key that stands twice.
 */
const REPEATED = /one-key-once/u;

/**
 * Writes a value as JSON.
 */
const writeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Where a scan finds something in a text.
 */
const placesIn = (text: string) => {
  return Array.map(scanJson(text).found, ({ path }) => {
    return path;
  });
};

describe('The scan of a JSON text', () => {
  it.each([
    {
      places: [['A']],
      text: '{"A": 1, "A": 2}',
      what: 'a key that stands twice',
    },
    {
      places: [['A']],
      text: String.String.raw`{"A": 1,"\u0041": 2}`,
      what: 'a key that stands twice and is written in two ways',
    },
    {
      places: [['A', 1, 'B']],
      text: '{"A": [{"B": 1}, {"B": 1, "C": [], "B": 2}]}',
      what: 'a key twice in one of two elements',
    },
    {
      places: [['A', 2]],
      text: '{"A": [1, [2, 3], { }]}',
      what: 'an empty object',
    },
    {
      places: [['Framing']],
      text: '{"Framing": {}}',
      what: 'an empty object in place of the framing blades',
    },
  ])('finds $what', ({ places, text }) => {
    assert.deepStrictEqual(placesIn(text), places);
  });

  it.each([
    {
      text: '{"A": {"B": 1}, "B": {"A": 1}}',
      what: 'one key in two objects',
    },
    {
      text: String.String.raw`{"A": "{},\"A\": [", "B": "\\"}`,
      what: 'brackets, commas and keys in a string',
    },
    {
      text: '{"Framing": [{}, {"Insertion": 1}]}',
      what: 'a framing blade that is left as it is',
    },
    {
      text: '{}',
      what: 'a file of one empty object, which misses its fields',
    },
  ])('takes $what', ({ text }) => {
    assert.deepStrictEqual(placesIn(text), []);
  });

  it.each([
    {
      deepest: 0,
      text: '1',
    },
    {
      deepest: 3,
      text: '{"A": [[1], [2]], "B": "[[[["}',
    },
  ])('counts how deep $text is nested', ({ deepest, text }) => {
    assert.strictEqual(scanJson(text).deepest, deepest);
  });

  it.each([
    {
      deepest: 33,
      text: `${String.repeat('[', 4_000_000)}{}`,
      what: 'nested four million deep',
    },
    {
      deepest: 0,
      text: `"${String.repeat(String.String.raw`\"`, 2_000_000)}`,
      what: 'with a string of quotes that is never closed',
    },
    {
      deepest: 0,
      text: `"${String.repeat(String.String.raw`\n`, 8_000_000)}"`,
      what: 'with a long string of escapes',
    },
  ])('gets through a file $what', ({ deepest, text }) => {
    assert.strictEqual(scanJson(text).deepest, deepest);
  });

  it.effect.prop('finds no key twice in what JSON writes', [Arbitrary.schema(Schema.Json)], ([value]) => {
    return Effect.gen(function* () {
      const text = yield* writeJson(value);

      const repeated = Array.filter(scanJson(text).found, ({ message }) => {
        return REPEATED.test(message);
      });

      assert.deepStrictEqual(repeated, []);
    });
  });
});
