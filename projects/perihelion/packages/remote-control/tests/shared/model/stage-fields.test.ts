import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireColour } from '#src/shared/api/stage-wire.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { between } from '#src/shared/model/measure-range.ts';
import { StageFieldUnnamed } from '#src/shared/model/stage-field-failures.ts';
import { requireStageFields } from '#src/shared/model/stage-fields.ts';

/**
 * A share, 0 to 1.
 */
const Share = Schema.Finite.check(between(0, 1));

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
          value: {
            highest: Option.some(1),
            isWhole: false,
            kind: 'number',
            lowest: Option.some(0),
          },
          wireName: 'Level',
        },
        {
          description: 'Which slot it holds.',
          fallback: Option.none(),
          isRepeated: true,
          name: 'slot',
          value: {
            highest: Option.none(),
            isWhole: true,
            kind: 'number',
            lowest: Option.none(),
          },
          wireName: 'Slot',
        },
      ],
    );
  });

  it('reads a yes or no by its C++ name, words as the stage writes them, a colour, a text, a list with its most and a group', () => {
    const client = Schema.Struct({
      blades: Schema.Array(Share).check(Schema.isMaxLength(4)),
      colour: LightColour,
      isOpen: Schema.Boolean,
      look: Schema.Struct({
        mode: Schema.Literals(['slow-fade', 'cut']),
      }),
      title: Schema.String,
    });

    const wire = Schema.Struct({
      bIsOpen: Schema.Boolean,
      Blades: Schema.Array(Share).check(Schema.isMaxLength(4)),
      Colour: WireColour,
      Look: Schema.Struct({
        Mode: Schema.Literals(['SlowFade', 'Cut']),
      }),
      Title: Schema.String,
    });

    const undescribed = {
      description: '',
      fallback: Option.none(),
      isRepeated: false,
    };

    assertSuccess(
      requireStageFields({
        client,
        wire,
      }),
      [
        {
          ...undescribed,
          name: 'blades',
          value: {
            element: {
              highest: Option.some(1),
              isWhole: false,
              kind: 'number',
              lowest: Option.some(0),
            },
            kind: 'list',
            most: Option.some(4),
          },
          wireName: 'Blades',
        },
        {
          ...undescribed,
          name: 'colour',
          value: {
            kind: 'colour',
          },
          wireName: 'Colour',
        },
        {
          ...undescribed,
          name: 'isOpen',
          value: {
            kind: 'switch',
          },
          wireName: 'bIsOpen',
        },
        {
          ...undescribed,
          name: 'look',
          value: {
            fields: [
              {
                ...undescribed,
                name: 'mode',
                value: {
                  kind: 'words',
                  words: ['SlowFade', 'Cut'],
                },
                wireName: 'Mode',
              },
            ],
            kind: 'group',
          },
          wireName: 'Look',
        },
        {
          ...undescribed,
          name: 'title',
          value: {
            kind: 'text',
          },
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
