import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';
import { PLACE_ORDER, PLACES } from '#src/shared/model/geography/places.ts';

describe('Places', () => {
  it('offers every shortcut place once, and no other', () => {
    assert.sameMembers([...PLACE_ORDER], [...PlaceIdSchema.literals]);
    assert.deepStrictEqual(Array.dedupe(PLACE_ORDER), PLACE_ORDER);
    assert.strictEqual(PLACES.length, PlaceIdSchema.literals.length);
  });
});
