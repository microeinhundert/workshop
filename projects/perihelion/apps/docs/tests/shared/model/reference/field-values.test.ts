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

  it('says the pattern of a text where it has one', () => {
    const any = StageValue.Text({
      pattern: Option.none(),
    });

    const named = StageValue.Text({
      pattern: Option.some('^[a-z]+$'),
    });

    assert.strictEqual(takesText(any, 'Name'), 'text');
    assert.strictEqual(takesText(named, 'Name'), 'text that matches `^[a-z]+$`');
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
