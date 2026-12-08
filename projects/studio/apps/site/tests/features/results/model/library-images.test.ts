import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { pageCount, pageImages } from '#src/features/results/model/library-images.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { groupCard, imageCard } from '#tests/helpers/listing-cards.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

describe('Library images', () => {
  it('shows the single images of a page in its order, leaving out group cards', () => {
    const images = pageImages(
      {
        generations: [imageCard('later'), groupCard('group'), imageCard('earlier')],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      },
      Option.none(),
    );

    assert.deepStrictEqual(
      Array.map(images, (image) => {
        return image.favorite.requestId;
      }),
      ['later', 'earlier'],
    );
  });

  it('sections the images by the day in the viewer’s zone', () => {
    const images = pageImages(
      {
        generations: [
          imageCard('evening', {
            created: '2026-12-08T02:31:00Z',
          }),
        ],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      },
      Option.some(NEW_YORK),
    );

    assert.deepStrictEqual(
      Array.map(images, (image) => {
        return image.day;
      }),
      [Option.some('Dec 7, 2026')],
    );
  });

  it('counts the images of the last page', () => {
    assert.strictEqual(
      pageCount({
        generations: [imageCard('a'), imageCard('b')],
        nextCursor: Option.none(),
        previousCursor: Option.none(),
      }),
      '2 images',
    );
  });

  it('says more images follow a page with a cursor', () => {
    assert.strictEqual(
      pageCount({
        generations: [imageCard('a')],
        nextCursor: Option.some(ListingCursorSchema.make('next')),
        previousCursor: Option.none(),
      }),
      '1 image · more below',
    );
  });
});
