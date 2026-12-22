import { assert, describe, it } from '@effect/vitest';
import { Function, Schema } from 'effect';

import { requireLevel, unreadMessage } from '#tests/helpers/level-field.ts';

/**
 * A number with a check no JSON Schema document can write: any but 3.
 */
const NOT_THREE = Schema.Finite.check(
  Schema.makeFilter((level) => {
    return level !== 3;
  }),
);

/**
 * A step of a chain, which holds the steps that follow it.
 */
interface Step {
  readonly beat: number;
  readonly next: readonly Step[];
}

describe('untoldFields', () => {
  it.each([
    {
      schema: Schema.suspend(Function.constant(NOT_THREE)),
      what: 'a suspended number with a check of its own',
    },
    {
      schema: Schema.suspend(Function.constant(Schema.FiniteFromString)),
      what: 'a suspended number written as a text',
    },
    {
      schema: Schema.Array(Schema.suspend(Function.constant(NOT_THREE))),
      what: 'a list whose elements are suspended and have a check of their own',
    },
    {
      schema: Schema.Union([Schema.Literal('a').check(Schema.makeFilter(Function.constFalse)), Schema.Literal('b')]),
      what: 'a word of a union with a check of its own',
    },
    {
      schema: Schema.flip(Schema.Array(Schema.Finite).check(Schema.isMaxLength(3))),
      what: 'a list with a check of its written form',
    },
    {
      schema: Schema.flip(Schema.Literals(['a', 'b']).check(Schema.makeFilter(Function.constTrue))),
      what: 'a union with a check of its written form',
    },
    {
      schema: Schema.Finite.check(
        Schema.makeFilter(Function.constTrue, {
          representation: {
            id: 'test/needsSchema',
            payload: null,
            schemas: [Schema.String.ast],
          },
          toJsonSchema: ({ schemas }) => {
            assert.lengthOf(schemas, 1);

            return {};
          },
        }),
      ),
      what: 'a check with a schema of its own to compile',
    },
  ])('has the read fail, naming the field: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(schema)), 'level');
  });

  it('follows a schema that holds itself to its end', () => {
    const step: Schema.Codec<Step> = Schema.Struct({
      beat: NOT_THREE,
      next: Schema.Array(
        Schema.suspend((): Schema.Codec<Step> => {
          return step;
        }),
      ),
    });

    assert.include(unreadMessage(requireLevel(step)), 'says more of beat than');
  });
});
