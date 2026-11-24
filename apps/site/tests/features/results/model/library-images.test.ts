import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { pageCount, pageImages } from '#src/features/results/model/library-images.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { groupCard, imageCard } from '#tests/helpers/listing-cards.ts';

describe('Library images', () => {
  it('shows the single images of a page in its order, leaving out group cards', () => {
    const images = pageImages({
      generations: [imageCard('later'), groupCard('group'), imageCard('earlier')],
      nextCursor: Option.none(),
    });

    assert.deepStrictEqual(
      Array.map(images, (image) => {
        return image.favorite.requestId;
      }),
      ['later', 'earlier'],
    );
  });

  it('counts the images of the last page', () => {
    assert.strictEqual(
      pageCount({
        generations: [imageCard('a'), imageCard('b')],
        nextCursor: Option.none(),
      }),
      '2 images',
    );
  });

  it('says more images follow a page with a cursor', () => {
    assert.strictEqual(
      pageCount({
        generations: [imageCard('a')],
        nextCursor: Option.some(ListingCursorSchema.make('next')),
      }),
      '1 image · more below',
    );
  });
});
