import { assert, describe, it } from '@effect/vitest';
import { Function, Schema } from 'effect';

import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';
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

/**
 * Schemas that say nothing of what their values are: records,
 * whose fields have no names to print, and values of any kind.
 */
const OPEN_VALUES = [
  {
    schema: Schema.Record(Schema.String, Schema.Unknown),
    what: 'a record of unknown values',
  },
  {
    schema: Schema.Record(Schema.String, Schema.Any),
    what: 'a record of any values',
  },
  {
    schema: Schema.Record(Schema.String, Schema.Never),
    what: 'a record of no values',
  },
  {
    schema: Schema.Record(Schema.String, Schema.Finite),
    what: 'a record of numbers',
  },
  {
    schema: Schema.Unknown,
    what: 'an unknown value',
  },
  {
    schema: Schema.Any,
    what: 'any value',
  },
];

/**
 * A struct that two fields may share.
 */
const BEATS = Schema.Struct({
  beat: NOT_THREE,
});

describe('The fields a reference cannot tell', () => {
  it.each([
    {
      schema: Schema.UniqueSymbol(Symbol.for('x')),
      what: 'a unique symbol',
    },
    {
      schema: Schema.Literal(1n),
      what: 'a big integer as a word',
    },
    {
      schema: Schema.Literals([1n, 2n]),
      what: 'big integers as words',
    },
    {
      schema: Schema.Literals(['a', 1n]),
      what: 'a text beside a big integer',
    },
    {
      schema: Schema.Union([Schema.UniqueSymbol(Symbol.for('x')), Schema.UniqueSymbol(Symbol.for('y'))]),
      what: 'a union of unique symbols',
    },
    {
      schema: Schema.Literal(3),
      what: 'a number as a word',
    },
    {
      schema: Schema.TemplateLiteral(['cue-', Schema.String]),
      what: 'a kind the reader does not name',
    },
    {
      schema: Schema.Tuple([Schema.Finite]),
      what: 'a tuple, which is no list',
    },
    {
      schema: Schema.Union([Schema.Literal('a'), Schema.Finite]),
      what: 'a union of a word and a number',
    },
  ])('has the read fail on a value it does not print: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(schema)), 'says more of level than');
  });

  it('has the read fail, naming the field, on a struct with a symbol for a key', () => {
    const fields = requireLevel(
      Schema.Struct({
        [Symbol.for('x')]: Schema.Finite,
      }),
    );

    assert.include(unreadMessage(fields), 'says more of level than');
  });

  it('has the read of a whole command fail on a symbol for a key', () => {
    const fields = requireStageFields({
      client: Schema.Struct({
        [Symbol.for('x')]: Schema.Finite,
      }),
      wire: Schema.Struct({}),
    });

    assert.include(unreadMessage(fields), 'says more of the whole object than');
  });

  it('has the read fail on a symbol for a key on the wire’s side', () => {
    const fields = requireStageFields({
      client: Schema.Struct({
        level: Schema.Finite,
      }),
      wire: Schema.Struct({
        Level: Schema.Finite,
        [Symbol.for('x')]: Schema.Finite,
      }),
    });

    assert.include(unreadMessage(fields), 'The wire’s schema of the whole object');
  });

  it.each([
    {
      client: Schema.Struct({
        high: BEATS,
        low: BEATS,
      }),
      paths: 'high.beat, low.beat',
      what: 'two fields',
    },
    {
      client: Schema.Struct({
        heads: Schema.Array(BEATS),
      }),
      paths: 'heads[].beat',
      what: 'a list',
    },
  ])('names a field by its path, in a struct held by $what', ({ client, paths }) => {
    const fields = requireStageFields({
      client,
      wire: Schema.Struct({}),
    });

    assert.include(unreadMessage(fields), `says more of ${paths} than`);
  });

  it.each(OPEN_VALUES)('has the read of a field fail: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(schema)), 'says more of level than');
  });

  it.each(OPEN_VALUES)('has the read of a list fail, naming its field: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(Schema.Array(schema))), 'says more of level than');
  });

  it.each(OPEN_VALUES)('has the read of a whole command fail: $what', ({ schema }) => {
    const fields = requireStageFields({
      client: schema,
      wire: Schema.Struct({}),
    });

    assert.include(unreadMessage(fields), 'says more of the whole object than');
  });

  it.each([
    {
      schema: Schema.Struct({}),
      what: 'a field',
    },
    {
      schema: Schema.Array(Schema.Struct({})),
      what: 'a list’s element',
    },
  ])('has the read fail on a struct of no field, which would print as nothing: $what', ({ schema }) => {
    assert.include(unreadMessage(requireLevel(schema)), 'What the client’s schema says of level');
  });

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
    assert.include(unreadMessage(requireLevel(schema)), 'says more of level than');
  });

  it('names a field once where two words of its set have a check of their own', () => {
    const word = Schema.makeFilter(Function.constTrue);

    const fields = requireLevel(Schema.Union([Schema.Literal('a').check(word), Schema.Literal('b').check(word)]));

    assert.include(unreadMessage(fields), 'says more of level than');
  });

  it('names two fields that have one path apart', () => {
    const fields = requireStageFields({
      client: Schema.Struct({
        cue: Schema.Struct({
          beat: NOT_THREE,
        }),
        'cue.beat': NOT_THREE,
      }),
      wire: Schema.Struct({}),
    });

    assert.include(unreadMessage(fields), 'says more of cue.beat, cue.beat than');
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

    assert.include(unreadMessage(requireLevel(step)), 'says more of level.beat than');
  });
});
