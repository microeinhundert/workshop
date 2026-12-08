import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isEmptyListing, listingCount } from '#src/features/generations/model/listing-display.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

describe('Listing display', () => {
  it('shows the placeholder of a page that lists nothing', () => {
    assert.isTrue(
      isEmptyListing({
        generations: [],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      }),
    );
  });

  it('shows the listing of a page with an entry', () => {
    assert.isFalse(
      isEmptyListing({
        generations: [imageCard('job')],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      }),
    );
  });

  it('shows the count of the last page as it is', () => {
    const page = {
      generations: [imageCard('job')],
      nextCursor: Option.none(),
      previousCursor: Option.none(),
    };

    assert.strictEqual(listingCount(page, '1 image'), '1 image');
  });

  it('adds that more follow to the count of a page with a cursor', () => {
    const page = {
      generations: [imageCard('job')],
      nextCursor: Option.some(ListingCursorSchema.make('next')),
      previousCursor: Option.none(),
    };

    assert.strictEqual(listingCount(page, '1 image'), '1 image · more below');
  });
});
