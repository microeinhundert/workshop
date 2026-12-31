import { assert, describe, it } from '@effect/vitest';
import { type RangeEnd, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Option } from 'effect';

import { takesText, valueBlocks } from '#src/shared/model/reference/field-values.ts';

/**
 * An end of a range, which takes its own number or stops short of it.
 */
const end = (value: number, isIncluded: boolean) => {
  return Option.some({
    isIncluded,
    value,
  });
};

/**
 * No end, or no steps.
 */
const OPEN = Option.none();

/**
 * A number with the ends of its range and its steps.
 */
interface Range {
  readonly highest: Option.Option<RangeEnd>;
  readonly lowest: Option.Option<RangeEnd>;
  readonly mayBeOff?: boolean;
  readonly step?: number;
  readonly text: string;
}

/**
 * Every kind of range a number's checks can give, with the words of its cell.
 */
const RANGES: readonly Range[] = [
  {
    highest: end(8, true),
    lowest: end(0, true),
    text: '0 to 8',
  },
  {
    highest: OPEN,
    lowest: end(0, true),
    text: '0 or more',
  },
  {
    highest: OPEN,
    lowest: end(0, false),
    text: 'more than 0',
  },
  {
    highest: end(8, true),
    lowest: OPEN,
    text: '8 or less',
  },
  {
    highest: end(8, false),
    lowest: OPEN,
    text: 'less than 8',
  },
  {
    highest: end(8, false),
    lowest: end(0, true),
    text: '0 or more and less than 8',
  },
  {
    highest: end(8, true),
    lowest: end(0, false),
    text: 'more than 0 and 8 or less',
  },
  {
    highest: OPEN,
    lowest: OPEN,
    text: 'any number',
  },
  {
    highest: end(1, true),
    lowest: end(0, true),
    step: 0.5,
    text: '0 to 1, in steps of 0.5',
  },
  {
    highest: end(192, true),
    lowest: end(0.25, true),
    mayBeOff: true,
    text: '0, or 0.25 to 192',
  },
];

/**
 * A text with its bounds and its pattern, and the words of its cell.
 */
interface TextCase {
  readonly least: Option.Option<number>;
  readonly most: Option.Option<number>;
  readonly pattern: Option.Option<string>;
  readonly text: string;
}

/**
 * Every kind of text a schema's checks can give.
 */
const TEXTS: readonly TextCase[] = [
  {
    least: OPEN,
    most: OPEN,
    pattern: OPEN,
    text: 'text',
  },
  {
    least: OPEN,
    most: OPEN,
    pattern: Option.some('^[a-z]+$'),
    text: 'text that matches `^[a-z]+$`',
  },
  {
    least: Option.some(1),
    most: Option.some(262_144),
    pattern: OPEN,
    text: 'text of 1 to 262,144 characters',
  },
  {
    least: OPEN,
    most: Option.some(64),
    pattern: OPEN,
    text: 'text of at most 64 characters',
  },
  {
    least: Option.some(2),
    most: OPEN,
    pattern: Option.some('^[a-z]+$'),
    text: 'text of at least 2 characters that matches `^[a-z]+$`',
  },
  {
    least: Option.some(5),
    most: Option.some(5),
    pattern: OPEN,
    text: 'text of 5 characters',
  },
  {
    least: Option.some(1),
    most: Option.some(1),
    pattern: OPEN,
    text: 'text of 1 character',
  },
  {
    least: Option.some(1),
    most: OPEN,
    pattern: OPEN,
    text: 'text of at least 1 character',
  },
  {
    least: OPEN,
    most: Option.some(1),
    pattern: OPEN,
    text: 'text of at most 1 character',
  },
];

describe('takesText', () => {
  it.each(RANGES)('says a number’s range as its checks have it: $text', ({ highest, lowest, mayBeOff = false, step, text }) => {
    const value = StageValue.Number({
      highest,
      isWhole: false,
      lowest,
      mayBeOff,
      step: Option.fromUndefinedOr(step),
    });

    assert.strictEqual(takesText(value, 'Level'), text);
  });

  it('says what a colour takes, a preset only where one may be followed', () => {
    const own = StageValue.Colour({
      mayFollowPreset: false,
    });

    const following = StageValue.Colour({
      mayFollowPreset: true,
    });

    assert.strictEqual(takesText(own, 'Color'), 'a colour: `R`, `G` and `B`, each 0 to 1 and 0 where left out');
    assert.strictEqual(takesText(following, 'Color'), 'a colour: `R`, `G` and `B`, each 0 to 1 and 0 where left out, or `Preset` alone, the name of a [colour preset](/docs/lights/presets)');
  });

  it.each(TEXTS)('says of a text: $text', ({ least, most, pattern, text }) => {
    const value = StageValue.Text({
      least,
      most,
      pattern,
    });

    assert.strictEqual(takesText(value, 'Name'), text);
  });

  it('links a list of words to a table of them the page has', () => {
    const value = StageValue.List({
      element: StageValue.Words({
        words: [
          {
            name: 'linear',
            wireName: 'Linear',
          },
        ],
      }),
      least: Option.none(),
      most: Option.none(),
    });

    const blocks = valueBlocks([
      {
        description: 'The prisms to turn in.',
        fallback: Option.none(),
        isRepeated: false,
        name: 'prisms',
        value,
        wireName: 'Prisms',
      },
    ]);

    assert.strictEqual(takesText(value, 'Prisms'), 'list of [a value of `Prisms`](#values-of-prisms)');
    assert.strictEqual(blocks[0], '### Values of `Prisms`');
  });
});
