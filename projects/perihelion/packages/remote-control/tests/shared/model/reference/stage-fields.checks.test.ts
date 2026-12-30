import { assert, describe, it } from '@effect/vitest';
import { assertSuccess, assertTrue } from '@effect/vitest/utils';
import { Option, pipe, Predicate, Result, Schema } from 'effect';

import { StageValue } from '#src/shared/model/reference/stage-field.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';
import { requireLevel, unreadMessage } from '#tests/helpers/level-field.ts';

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
        mayBeOff: false,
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
        mayBeOff: false,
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
      schema: Schema.Union([
        Schema.Struct({
          beat: Schema.Finite,
        }),
        Schema.Struct({
          bar: Schema.Finite,
        }),
      ]),
      what: 'any of two objects',
    },
    {
      schema: Schema.Union([Schema.Literal(0), Schema.Finite, Schema.String]),
      what: 'a number, 0 or a text',
    },
    {
      schema: Schema.Union([Schema.Literal(1), Schema.Finite.check(Schema.isGreaterThan(2))]),
      what: 'a number beside a range that is not 0',
    },
    {
      schema: Schema.Array(Schema.Finite).check(Schema.isUnique()),
      what: 'a list whose elements must differ',
    },
    {
      schema: Schema.String.check(Schema.isBetweenLength(4, 8)),
      what: 'a text of four characters or more, which the document writes as two',
    },
    {
      schema: Schema.String.check(Schema.isMaxLength(8)),
      what: 'a text that may be empty, whose length the document counts otherwise than the check',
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

  it('fails with the failure of the read, where a field’s schema has a keyword no reference tells', () => {
    const failure = pipe(requireLevel(Schema.Array(Schema.Finite).check(Schema.isUnique())), Result.getFailure, Option.getOrThrow);

    assertTrue(Predicate.isTagged(failure, 'StageFieldUnread'));
    assertTrue(Schema.isSchemaError(failure.cause));
    assert.include(failure.message, failure.cause.message);
  });

  it('fails with what Effect threw, where it writes no document of a command’s schema', () => {
    const fields = requireStageFields({
      client: Schema.Struct({}),
      wire: Schema.Struct({
        [Symbol.for('Level')]: Schema.Finite,
      }),
    });

    const failure = pipe(fields, Result.getFailure, Option.getOrThrow);

    assertTrue(Predicate.isTagged(failure, 'StageFieldUnread'));
    assertTrue(Predicate.isError(failure.cause));
    assert.include(failure.message, failure.cause.message);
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
