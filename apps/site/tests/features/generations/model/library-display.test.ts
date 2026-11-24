import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isEmptyListing } from '#src/features/generations/model/library-display.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

describe('Library display', () => {
  it('shows the placeholder of a page that lists nothing', () => {
    assert.isTrue(
      isEmptyListing({
        generations: [],
        nextCursor: Option.none(),
      }),
    );
  });

  it('shows the listing of a page with an image', () => {
    assert.isFalse(
      isEmptyListing({
        generations: [imageCard('job')],
        nextCursor: Option.none(),
      }),
    );
  });
});
