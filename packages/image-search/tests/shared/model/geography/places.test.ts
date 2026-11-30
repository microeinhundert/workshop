import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { PLACE_ORDER, PLACES } from '#src/shared/model/geography/places.ts';

describe('Places', () => {
  it('offers every shortcut place once, in the order of its id', () => {
    assert.deepStrictEqual(
      Array.map(PLACES, (place) => {
        return place.id;
      }),
      [...PLACE_ORDER],
    );
  });
});
