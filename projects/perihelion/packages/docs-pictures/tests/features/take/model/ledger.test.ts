import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { dueReason, recorded } from '#src/features/take/model/ledger.ts';

/**
 * What a picture was taken by.
 */
const TAKEN = {
  recipe: 'a',
  stage: 'b',
};

describe('The ledger of the pictures', () => {
  it.each([
    {
      due: Option.some('never taken by its recipe'),
      taken: Option.none(),
      what: 'a picture it does not know',
    },
    {
      due: Option.some('its recipe or a request changed'),
      taken: Option.some({
        recipe: 'old',
        stage: 'b',
      }),
      what: 'a picture whose recipe changed',
    },
    {
      due: Option.some('the stage changed'),
      taken: Option.some({
        recipe: 'a',
        stage: 'old',
      }),
      what: 'a picture of an older stage',
    },
    {
      due: Option.none(),
      taken: Option.some(TAKEN),
      what: 'nothing of a picture taken by today’s recipe on today’s stage',
    },
  ])('says of $what why it is due', ({ due, taken }) => {
    assert.deepStrictEqual(dueReason(taken, TAKEN), due);
  });

  it('keeps the pictures not taken this time, and drops those that have no recipe any more', () => {
    const before = {
      flames: TAKEN,
      gone: TAKEN,
    };

    const taken = {
      smoke: TAKEN,
    };

    assert.deepStrictEqual(recorded(before, taken, ['flames', 'smoke']), {
      flames: TAKEN,
      smoke: TAKEN,
    });
  });
});
