import { assert, describe, it } from '@effect/vitest';

import { focusFaults, type FocusStop } from '#src/shared/model/focus-walk.ts';

/**
 * A button of 100 by 40 pixels, where its left upper corner is.
 */
const placeAt = (left: number, top: number): FocusStop['place'] => {
  return {
    bottom: top + 40,
    left,
    right: left + 100,
    top,
  };
};

/**
 * A stop in the upper left corner that shows the focus.
 */
const FIRST: FocusStop = {
  changedPixels: 600,
  isBehindLast: true,
  name: 'First',
  place: placeAt(0, 100),
};

/**
 * The stop after it, right of it in the same row.
 */
const SECOND: FocusStop = {
  changedPixels: 600,
  isBehindLast: true,
  name: 'Second',
  place: placeAt(120, 110),
};

/**
 * What {@link SECOND} is told of where it stands before the first in the window.
 */
const STANDS_BEFORE = '"Second" has the focus after "First" and stands before it in the window';

describe('focusFaults', () => {
  it.each([
    {
      expected: [],
      second: SECOND,
      title: 'lets a stop further right in the row pass',
    },
    {
      expected: [],
      second: {
        ...SECOND,
        place: placeAt(0, 200),
      },
      title: 'lets a stop below pass',
    },
    {
      expected: [],
      second: {
        ...SECOND,
        place: placeAt(300, 0),
      },
      title: 'lets a stop pass that begins higher in a column further right',
    },
    {
      expected: [STANDS_BEFORE],
      second: {
        ...SECOND,
        place: placeAt(-120, 110),
      },
      title: 'finds a stop further left in the row',
    },
    {
      expected: [STANDS_BEFORE],
      second: {
        ...SECOND,
        place: placeAt(0, 0),
      },
      title: 'finds a stop above',
    },
    {
      expected: ['"Second" has the focus after "First" and is read out before it'],
      second: {
        ...SECOND,
        isBehindLast: false,
      },
      title: 'finds a stop that stands before the last in the document',
    },
    {
      expected: ['"Second" does not show that it has the focus (47 pixels change)'],
      second: {
        ...SECOND,
        changedPixels: 47,
      },
      title: 'finds a stop whose mark is too small to see',
    },
  ])('$title', ({ expected, second }) => {
    const faults = focusFaults({
      hasLeft: true,
      missed: [],
      stops: [FIRST, second],
    });

    assert.deepStrictEqual(faults, expected);
  });

  it('finds what is never reached, and a story the focus never leaves', () => {
    const faults = focusFaults({
      hasLeft: false,
      missed: ['Second'],
      stops: [FIRST],
    });

    assert.deepStrictEqual(faults, ['the focus never leaves the story', '"Second" is never reached']);
  });
});
