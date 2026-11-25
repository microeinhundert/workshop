import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Option, Tuple } from 'effect';

import { additionChoices, additionCount, additionTitle, countProblem, isStepOff, steppedEntry } from '#src/features/generations/model/group-addition.ts';

describe('Group addition', () => {
  it.each(
    Tuple.make(
      {
        entry: '1',
        expected: Option.some(1),
      },
      {
        entry: '50',
        expected: Option.some(50),
      },
      {
        entry: '0',
        expected: Option.none(),
      },
      {
        entry: '51',
        expected: Option.none(),
      },
      {
        entry: '2.5',
        expected: Option.none(),
      },
      {
        entry: '',
        expected: Option.none(),
      },
    ),
  )('reads the count field $entry as $expected', ({ entry, expected }) => {
    assert.deepStrictEqual(additionCount(entry), expected);
  });

  it('refuses a count above the request limit with the range it accepts', () => {
    assertSome(countProblem('51'), 'Choose a whole number of images from 1 to 50.');
  });

  it('accepts a count within the request limit', () => {
    assertNone(countProblem('3'));
  });

  it.each(
    Tuple.make(
      {
        entry: '3',
        expected: '4',
        step: 1,
      },
      {
        entry: '3',
        expected: '2',
        step: -1,
      },
      {
        entry: '50',
        expected: '50',
        step: 1,
      },
      {
        entry: 'many',
        expected: '1',
        step: 1,
      },
    ),
  )('steps the count field $entry by $step to $expected', ({ entry, expected, step }) => {
    assert.strictEqual(steppedEntry(entry, step), expected);
  });

  it.each(
    Tuple.make(
      {
        entry: '1',
        isOff: true,
        step: -1,
      },
      {
        entry: '50',
        isOff: true,
        step: 1,
      },
      {
        entry: '2',
        isOff: false,
        step: -1,
      },
    ),
  )('turns the step by $step off at $entry: $isOff', ({ entry, isOff, step }) => {
    assert.strictEqual(isStepOff(entry, step), isOff);
  });

  it('names the number of paid images the addition submits', () => {
    assert.strictEqual(additionTitle(Option.some(3)), 'Add 3 images to this group?');
    assert.strictEqual(additionChoices(Option.some(3), false).confirm, 'Submit 3 paid images');
  });

  it('reads that it is submitting while the addition is submitted', () => {
    assert.strictEqual(additionChoices(Option.some(3), true).confirm, 'Submitting…');
  });
});
