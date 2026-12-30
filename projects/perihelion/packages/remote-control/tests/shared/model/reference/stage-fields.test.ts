import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { between, upToComposedLength, upToLength } from '#src/shared/model/measure-range.ts';
import { StageFieldUnnamed } from '#src/shared/model/reference/stage-field-failures.ts';
import { StageValue } from '#src/shared/model/reference/stage-field.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * A share, 0 to 1.
 */
const Share = Schema.Finite.check(between(0, 1));

/**
 * The end of a range that takes its own number.
 */
const included = (value: number) => {
  return Option.some({
    isIncluded: true,
    value,
  });
};

/**
 * What a share is read as.
 */
const SHARE = StageValue.Number({
  highest: included(1),
  isWhole: false,
  lowest: included(0),
  mayBeOff: false,
  step: Option.none(),
});

/**
 * What a field says that no annotation describes.
 */
const UNDESCRIBED = {
  description: '',
  fallback: Option.none(),
  isRepeated: false,
};

describe('requireStageFields', () => {
  it('reads a field with its two names, what it is, its range, the value the stage takes without it and how it is written', () => {
    const client = Schema.Struct({
      level: Share.annotate({
        default: 0.5,
        description: 'How bright it is.',
      }),
      slot: Schema.Int.annotate({
        description: 'Which slot it holds.',
      }).pipe(Schema.optionalKey),
    });

    const wire = Schema.Struct({
      Level: Share,
      Slot: deskOptional('Slot', Schema.Int),
    });

    assertSuccess(
      requireStageFields({
        client,
        wire,
      }),
      [
        {
          description: 'How bright it is.',
          fallback: Option.some(0.5),
          isRepeated: false,
          name: 'level',
          value: SHARE,
          wireName: 'Level',
        },
        {
          description: 'Which slot it holds.',
          fallback: Option.none(),
          isRepeated: true,
          name: 'slot',
          value: StageValue.Number({
            highest: Option.none(),
            isWhole: true,
            lowest: Option.none(),
            mayBeOff: false,
            step: Option.none(),
          }),
          wireName: 'Slot',
        },
      ],
    );
  });

  it('reads a yes or no by its C++ name, words with the stage’s for each, a colour with and without a preset, a text with a pattern, with a length and with neither, a list with its most and a group', () => {
    const client = Schema.Struct({
      blades: Schema.Array(Share).check(Schema.isMaxLength(4)),
      code: Schema.String.check(Schema.isPattern(/^[A-Z]+$/u)),
      colour: LightColour,
      gel: StageColour,
      isOpen: Schema.Boolean,
      look: Schema.Struct({
        mode: Schema.Literals(['slow-fade', 'cut']).annotate({
          default: 'slow-fade',
        }),
      }),
      name: Schema.String.check(upToComposedLength(6), Schema.isPattern(/\S/u)),
      note: Schema.String.check(upToLength(8)),
      title: Schema.String,
    });

    const wire = Schema.Struct({
      bIsOpen: Schema.Boolean,
      Blades: Schema.Array(Share).check(Schema.isMaxLength(4)),
      Code: Schema.String,
      Colour: LightColour.pipe(
        Schema.encodeKeys({
          blue: 'B',
          green: 'G',
          red: 'R',
        }),
      ),
      Gel: WireColour,
      Look: Schema.Struct({
        Mode: Schema.Literals(['SlowFade', 'Cut']),
      }),
      Name: Schema.String,
      Note: Schema.String,
      Title: Schema.String,
    });

    assertSuccess(
      requireStageFields({
        client,
        wire,
      }),
      [
        {
          ...UNDESCRIBED,
          name: 'blades',
          value: StageValue.List({
            element: SHARE,
            least: Option.none(),
            most: Option.some(4),
          }),
          wireName: 'Blades',
        },
        {
          ...UNDESCRIBED,
          name: 'code',
          value: StageValue.Text({
            least: Option.none(),
            most: Option.none(),
            pattern: Option.some('^[A-Z]+$'),
          }),
          wireName: 'Code',
        },
        {
          ...UNDESCRIBED,
          name: 'colour',
          value: StageValue.Colour({
            mayFollowPreset: false,
          }),
          wireName: 'Colour',
        },
        {
          ...UNDESCRIBED,
          name: 'gel',
          value: StageValue.Colour({
            mayFollowPreset: true,
          }),
          wireName: 'Gel',
        },
        {
          ...UNDESCRIBED,
          name: 'isOpen',
          value: StageValue.Switch(),
          wireName: 'bIsOpen',
        },
        {
          ...UNDESCRIBED,
          name: 'look',
          value: StageValue.Group({
            fields: [
              {
                ...UNDESCRIBED,
                fallback: Option.some('SlowFade'),
                name: 'mode',
                value: StageValue.Words({
                  words: [
                    {
                      name: 'slow-fade',
                      wireName: 'SlowFade',
                    },
                    {
                      name: 'cut',
                      wireName: 'Cut',
                    },
                  ],
                }),
                wireName: 'Mode',
              },
            ],
          }),
          wireName: 'Look',
        },
        {
          ...UNDESCRIBED,
          name: 'name',
          value: StageValue.Text({
            least: Option.some(1),
            most: Option.some(6),
            pattern: Option.some(String.raw`\S`),
          }),
          wireName: 'Name',
        },
        {
          ...UNDESCRIBED,
          name: 'note',
          value: StageValue.Text({
            least: Option.some(1),
            most: Option.some(8),
            pattern: Option.none(),
          }),
          wireName: 'Note',
        },
        {
          ...UNDESCRIBED,
          name: 'title',
          value: StageValue.Text({
            least: Option.none(),
            most: Option.none(),
            pattern: Option.none(),
          }),
          wireName: 'Title',
        },
      ],
    );
  });

  it('fails, naming the field, where Remote Control has no field of its name', () => {
    assertFailure(
      requireStageFields({
        client: Schema.Struct({
          level: Share,
        }),
        wire: Schema.Struct({
          Brightness: Share,
        }),
      }),
      StageFieldUnnamed.make({
        message: 'The client’s field level is none of the fields Remote Control takes: Brightness.',
      }),
    );
  });

  it('reads no field of a command that carries nothing', () => {
    const empty = Schema.Struct({});

    assertSuccess(
      requireStageFields({
        client: empty,
        wire: empty,
      }),
      [],
    );
  });
});
