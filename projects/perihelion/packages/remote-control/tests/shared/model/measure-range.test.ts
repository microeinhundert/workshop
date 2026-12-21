import { describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Result, Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import { atLeast, between } from '#src/shared/model/measure-range.ts';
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

  it('words the client’s measures by their ranges, both ends included', () => {
    assertFailure(requireMeasure(Level, 2), 'Expected 0 to 1');
    assertFailure(requireMeasure(FixtureIndex, -1), 'Expected 0 or more');
    assertFailure(requireMeasure(Tempo, -1), 'Expected 0 or more');
  });
});
