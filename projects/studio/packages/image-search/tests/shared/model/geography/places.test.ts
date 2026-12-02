import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';
import { PLACES } from '#src/shared/model/geography/places.ts';

describe('Places', () => {
  it('offers every shortcut place once, in the order of its id', () => {
    assert.deepStrictEqual(
      Array.map(PLACES, (place) => {
        return place.id;
      }),
      [...PlaceIdSchema.literals],
    );
  });
});
