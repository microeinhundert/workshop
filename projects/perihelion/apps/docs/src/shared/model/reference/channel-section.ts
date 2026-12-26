import { placedFields, type StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Match, Option, pipe, Result, String } from 'effect';

import { fieldTable } from '#src/shared/model/reference/field-sections.ts';
import { plainListText, takesText } from '#src/shared/model/reference/field-values.ts';

/**
 * What the shared section says of the channels of a command before its tables.
 */
const SPREAD_LEAD = [
  'A channel takes `Values`, a `Phaser` or a `Swing`, each written plain: `"Dimmer": {"Values": [0.5]}` sets one value for all the entry names. [Selection rules](/docs/lights/selection-rules) shows how several are spread, and [Phasers](/docs/lights/phasers) how a channel moves by itself.',
  'A channel of whole numbers, such as a gobo, goes from value to value at once, so it has no `bIsStepped`, `Transition` or `Swing`. A colour has no `Swing`.',
];

/**
 * What it says of the channels of a picture on the screens, which spread nothing.
 */
const PICTURE_LEAD = [
  'A channel takes `Values`, a `Phaser` or a `Swing`, each written plain: `"Level": {"Values": [0.5]}`. A picture has one value and one phase for all the panels that show it. [Phasers](/docs/lights/phasers) shows how a channel moves by itself, and `PhaseAcross` of a use sends the movement from panel to panel.',
  'A channel of whole numbers, such as `Count`, goes from value to value at once, so it has no `Transition` or `Swing`.',
];

/**
 * What it says of the channels of an answer.
 */
const ANSWER_LEAD = ['A channel holds what it was given: `Values`, a `Phaser` or a `Swing`. What it was not given comes back empty.'];

/**
 * What the steps of a channel's phaser take as their value, and those of its swing.
 */
const STEP_VALUE = 'a value of the channel; in a `Swing`, a number at most as far from 0 as the channel’s range is wide';

/**
 * What a field of a channel takes, whichever channel it is, so one that takes the channel's own values says that.
 */
const takesInChannel = ({ value, wireName }: StageField) => {
  return Match.value(wireName).pipe(
    Match.when('Value', Function.constant(STEP_VALUE)),
    Match.when('Values', () => {
      return Option.match(Option.liftPredicate(value, StageValue.$is('List')), {
        onNone: Function.constant(STEP_VALUE),
        onSome: (list) => {
          return plainListText(list, 'a value of the channel');
        },
      });
    }),
    Match.orElse(() => {
      return takesText(value, wireName);
    }),
  );
};

/**
 * The fields right below a path among a channel's fields (`.Phaser`), none where it has no such path.
 */
const fieldsBelow = (channel: readonly StageField[], path: string) => {
  return pipe(
    placedFields(channel, ''),
    Array.filterMap(({ field, path: own }) => {
      if (own === `${path}.${field.wireName}`) {
        return Result.succeed(field);
      }

      return Result.failVoid;
    }),
  );
};

/**
 * The fields of a step, each phaser's own, with what it is in a swing where the two differ.
 */
const stepFields = (channel: readonly StageField[]) => {
  const swung = fieldsBelow(channel, '.Swing.Steps[]');

  return Array.map(fieldsBelow(channel, '.Phaser.Steps[]'), (field): StageField => {
    const other = Array.findFirst(swung, ({ description, wireName }) => {
      return wireName === field.wireName && description !== field.description;
    });

    return Option.match(other, {
      onNone: Function.constant(field),
      onSome: ({ description }) => {
        return {
          ...field,
          description: `${field.description} In a \`Swing\`: ${String.uncapitalize(description)}`,
        };
      },
    });
  });
};

/**
 * The fields of the first channel below the fields that takes all a channel can, its swing included.
 */
const fullChannel = (fields: readonly StageField[]) => {
  return pipe(
    placedFields(fields, ''),
    Array.filterMap(({ field }) => {
      return Result.liftPredicate(field.value, StageValue.$is('Channel'), Function.constVoid);
    }),
    Array.findFirst(({ fields: held }) => {
      return Array.some(held, ({ wireName }) => {
        return wireName === 'Swing';
      });
    }),
  );
};

/**
 * What the section says before its tables, by whether the page is a command's and whether its channels spread values,
 * which one that can step between them does.
 */
const leadOf = (channel: readonly StageField[], isCommand: boolean) => {
  if (!isCommand) {
    return ANSWER_LEAD;
  }

  const isSpread = Array.some(channel, ({ wireName }) => {
    return wireName === 'bIsStepped';
  });

  if (isSpread) {
    return SPREAD_LEAD;
  }

  return PICTURE_LEAD;
};

/**
 * What every channel of a command or an answer takes, as the blocks of its page, once for all of them; none for one
 * without channels.
 */
export const channelBlocks = (fields: readonly StageField[], isCommand: boolean): readonly string[] => {
  // None of a channel's fields repeats its name.
  const use = {
    hasGenerator: false,
    hasRepeated: false,
    isCommand,
  };

  return Option.match(fullChannel(fields), {
    onNone: Function.constant([]),
    onSome: ({ fields: channel }) => {
      return [
        '### Channels',
        ...leadOf(channel, isCommand),
        fieldTable(fieldsBelow(channel, ''), use, takesInChannel),
        '### `Phaser` and `Swing`',
        fieldTable(fieldsBelow(channel, '.Phaser'), use, takesInChannel),
        '### `Phaser.Steps[]` and `Swing.Steps[]`',
        fieldTable(stepFields(channel), use, takesInChannel),
      ];
    },
  });
};
