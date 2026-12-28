import { describe, it } from '@effect/vitest';
import { assertFailure, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Result, Schema, SchemaRepresentation } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import { atLeast, between, upToComposedLength, upToComposedLengthReviver, upToLength } from '#src/shared/model/measure-range.ts';
import { Tempo } from '#src/shared/model/show-measures.ts';

/**
 * The number decoded with the schema, failing with the message of its refusal.
 */
const requireMeasure = <Value>(schema: Schema.Codec<Value, number>, value: number) => {
  return Result.mapError(Schema.decodeResult(schema)(value), (error) => {
    return error.message;
  });
};

describe('Measure range', () => {
  it.each([
    {
      expected: 'Expected 0 to 1',
      schema: Schema.Finite.check(between(0, 1)),
      value: 1.5,
    },
    {
      expected: 'Expected -30 to 30',
      schema: Schema.Finite.check(between(-30, 30)),
      value: -31,
    },
    {
      expected: 'Expected 0 or more',
      schema: Schema.Finite.check(atLeast(0)),
      value: -1,
    },
  ])('refuses $value in its own words, $expected', ({ expected, schema, value }) => {
    assertFailure(requireMeasure(schema, value), expected);
  });

  it.each([{ text: '' }, { text: 'nine char' }])('refuses the text "$text" past a range of characters in its own words', ({ text }) => {
    const read = Schema.decodeResult(Schema.String.check(upToLength(8)))(text);

    assertFailure(
      Result.mapError(read, ({ message }) => {
        return message;
      }),
      'Expected 1 to 8 characters',
    );
  });

  it('counts a text composed where asked to, says so in its document, and is restored as the same check from its representation', () => {
    const name = Schema.String.check(upToComposedLength(2));
    const texts = ['e', 'e\u0301', 'e\u0301e\u0301', '', 'eee', 'e\u0301ee'];

    const restored = SchemaRepresentation.fromRepresentation(SchemaRepresentation.toRepresentation(name.ast), {
      revivers: [upToComposedLengthReviver],
    });

    deepStrictEqual(Array.map(texts, Schema.is(name)), [true, true, true, false, false, false]);
    deepStrictEqual(Array.map(texts, Schema.is(restored)), [true, true, true, false, false, false]);
    deepStrictEqual(Schema.toJsonSchemaDocument(name).schema, {
      allOf: [
        {
          maxComposedLength: 2,
          minLength: 1,
        },
      ],
      type: 'string',
    });
  });

  it('words the client’s measures by their ranges, both ends included', () => {
    assertFailure(requireMeasure(Level, 2), 'Expected 0 to 1');
    assertFailure(requireMeasure(FixtureIndex, -1), 'Expected 0 or more');
    assertFailure(requireMeasure(Tempo, -1), 'Expected 0 or more');
  });
});
