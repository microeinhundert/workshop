import { assert, describe, it } from '@effect/vitest';
import { type RangeEnd, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Option } from 'effect';

import { takesText } from '#src/shared/model/reference/field-values.ts';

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
];

describe('takesText', () => {
  it.each(RANGES)('says a number’s range as its checks have it: $text', ({ highest, lowest, step, text }) => {
    const value = StageValue.Number({
      highest,
      isWhole: false,
      lowest,
      step: Option.fromUndefinedOr(step),
    });

    assert.strictEqual(takesText(value, 'Level'), text);
  });
});
