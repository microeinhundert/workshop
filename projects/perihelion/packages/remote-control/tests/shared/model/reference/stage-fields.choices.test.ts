import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Array, Option, Result, Schema } from 'effect';

import { between } from '#src/shared/model/measure-range.ts';
import { heldFields, type StageField, StageValue } from '#src/shared/model/reference/stage-field.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';
import { requireLevel } from '#tests/helpers/level-field.ts';

/**
 * What a field says that no annotation describes.
 */
const UNDESCRIBED = {
  description: '',
  fallback: Option.none(),
  isRepeated: false,
};

/**
 * The field that says which form of a choice a value is of.
 */
const kindField = (name: string, wireName: string): StageField => {
  return {
    ...UNDESCRIBED,
    name: 'kind',
    value: StageValue.Words({
      words: [
        {
          name,
          wireName,
        },
      ],
    }),
    wireName: 'Kind',
  };
};

/**
 * A field every form of a choice has.
 */
const REACH: StageField = {
  ...UNDESCRIBED,
  name: 'reach',
  value: StageValue.Switch(),
  wireName: 'Reach',
};

/**
 * A choice of two forms, each with its kind and the field both have.
 */
const CHOICE = StageValue.Choice({
  forms: [
    [kindField('twirl', 'Twirl'), REACH],
    [kindField('echo', 'Echo'), REACH],
  ],
});

/**
 * A form of the choice as the client has it.
 */
const clientForm = (kind: string) => {
  return Schema.Struct({
    kind: Schema.Literal(kind),
    reach: Schema.Boolean,
  });
};

/**
 * A form of the choice as the wire writes it.
 */
const wireForm = (kind: string) => {
  return Schema.Struct({
    Kind: Schema.Literal(kind),
    Reach: Schema.Boolean,
  });
};

describe('requireStageFields on what takes one of two', () => {
  it('reads a number that takes 0 beside its range', () => {
    const Cycle = Schema.Union([Schema.Literal(0), Schema.Finite.check(between(0.25, 192))]);

    assertSuccess(
      Result.map(requireLevel(Cycle), Array.head),
      Option.some(
        StageValue.Number({
          highest: Option.some({
            isIncluded: true,
            value: 192,
          }),
          isWhole: false,
          lowest: Option.some({
            isIncluded: true,
            value: 0.25,
          }),
          mayBeOff: true,
          step: Option.none(),
        }),
      ),
    );
  });

  it('reads exactly one of several objects as a choice', () => {
    const read = requireStageFields({
      client: Schema.Struct({
        effect: Schema.Union([clientForm('twirl'), clientForm('echo')], {
          mode: 'oneOf',
        }),
      }),
      wire: Schema.Struct({
        Effect: Schema.Union([wireForm('Twirl'), wireForm('Echo')]),
      }),
    });

    assertSuccess(read, [
      {
        ...UNDESCRIBED,
        name: 'effect',
        value: CHOICE,
        wireName: 'Effect',
      },
    ]);
  });

  it('gives the fields a choice holds once each, with the words of every form', () => {
    const kinds = StageValue.Words({
      words: [
        {
          name: 'twirl',
          wireName: 'Twirl',
        },
        {
          name: 'echo',
          wireName: 'Echo',
        },
      ],
    });

    assert.deepStrictEqual(
      heldFields(CHOICE),
      Option.some({
        fields: [
          {
            ...kindField('twirl', 'Twirl'),
            value: kinds,
          },
          REACH,
        ],
        suffix: '',
      }),
    );
  });
});
