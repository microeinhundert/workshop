import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Array, Option, pipe, Result, Schema } from 'effect';

import { type StageFieldFailure, StageFieldUnread } from '#src/shared/model/stage-field-failures.ts';
import { StageValue } from '#src/shared/model/stage-field.ts';
import { requireStageFields } from '#src/shared/model/stage-fields.ts';

/**
 * What the reader makes of the one field, `level`, of a struct the wire writes by the same schema.
 */
const requireLevel = (schema: Schema.Codec<unknown, unknown>) => {
  const fields = requireStageFields({
    client: Schema.Struct({
      level: schema,
    }),
    wire: Schema.Struct({
      Level: schema,
    }),
  });

  return Result.map(
    fields,
    Array.map(({ value }) => {
      return value;
    }),
  );
};

/**
 * The message of a read that failed with `StageFieldUnread`, none for one that did not.
 */
const unreadMessage = <Value>(read: Result.Result<Value, StageFieldFailure>) => {
  return pipe(
    read,
    Result.getFailure,
    Option.filter(Schema.is(StageFieldUnread)),
    Option.map(({ message }) => {
      return message;
    }),
    Option.getOrUndefined,
  );
};

describe('requireStageFields on the checks of a field', () => {
  it('reads an end that is left out of a range', () => {
    const value = requireLevel(Schema.Finite.check(Schema.isGreaterThan(0), Schema.isLessThan(10)));

    assertSuccess(value, [
      StageValue.Number({
        highest: Option.some({
          isIncluded: false,
          value: 10,
        }),
        isWhole: false,
        lowest: Option.some({
          isIncluded: false,
          value: 0,
        }),
        step: Option.none(),
      }),
    ]);
  });

  it('reads the steps a number goes in', () => {
    const value = requireLevel(Schema.Finite.check(Schema.isMultipleOf(0.5)));

    assertSuccess(value, [
      StageValue.Number({
        highest: Option.none(),
        isWhole: false,
        lowest: Option.none(),
        step: Option.some(0.5),
      }),
    ]);
  });

  it.each([
    {
      schema: Schema.NullOr(Schema.Finite),
      what: 'a value or nothing',
    },
    {
      schema: Schema.Union([Schema.Struct({}), Schema.String]),
      what: 'one of two kinds of value',
    },
    {
      schema: Schema.Array(Schema.Finite).check(Schema.isMinLength(1)),
      what: 'a list with a least length',
    },
    {
      schema: Schema.String.check(Schema.isMaxLength(8)),
      what: 'a text with a most length',
    },
    {
      schema: Schema.Record(Schema.String, Schema.Finite),
      what: 'an object of any fields',
    },
    {
      schema: Schema.Finite.check(
        Schema.makeFilter((level) => {
          return level !== 3;
        }),
      ),
      what: 'a number with a check of its own',
    },
    {
      schema: Schema.Array(
        Schema.String.check(
          Schema.makeFilter((text) => {
            return text !== 'off';
          }),
        ),
      ),
      what: 'a list whose elements have a check of their own',
    },
    {
      schema: Schema.Finite.check(
        Schema.makeFilterGroup([
          Schema.makeFilter((level) => {
            return level !== 3;
          }),
        ]),
      ),
      what: 'a check of its own in a group of checks',
    },
    {
      schema: Schema.String.check(Schema.isPattern(/^a/iu)),
      what: 'a pattern no JSON Schema can write',
    },
    {
      schema: Schema.FiniteFromString,
      what: 'a number written as a text',
    },
    {
      schema: Schema.URL,
      what: 'an address, which is written as a text',
    },
  ])('fails, naming the field, rather than leave out what no reference tells: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(schema)), 'level');
  });

  it('reads the fields of an object with a check of the whole, which the fields’ descriptions tell', () => {
    const fields = requireLevel(
      Schema.Struct({
        end: Schema.Finite,
      }).check(
        Schema.makeFilter(({ end }) => {
          return end !== 3;
        }),
      ),
    );

    assert.isUndefined(unreadMessage(fields));
  });

  it.each([
    {
      schema: Schema.String,
      what: 'a text',
    },
    {
      schema: Schema.Never,
      what: 'nothing at all',
    },
  ])('fails where a command is no object: $what', ({ schema }) => {
    const fields = requireStageFields({
      client: schema,
      wire: Schema.Struct({}),
    });

    assert.include(unreadMessage(fields), 'the whole object');
  });

  it('fails, naming the field, where the client has more words than the wire', () => {
    const fields = requireStageFields({
      client: Schema.Struct({
        mode: Schema.Literals(['slow-fade', 'cut', 'hold']),
      }),
      wire: Schema.Struct({
        Mode: Schema.Literals(['SlowFade', 'Cut']),
      }),
    });

    assert.include(unreadMessage(fields), 'The client has 3 words for mode and the wire 2');
  });
});
