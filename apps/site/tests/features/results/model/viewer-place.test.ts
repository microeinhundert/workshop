import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { cardImage, imageKey, ImageKeySchema, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { keyAt, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The viewer images of cards with the given request IDs, in order.
 */
const images = (...requestIds: readonly string[]) => {
  return Array.map(requestIds, (requestId) => {
    return cardImage(imageCard(requestId));
  });
};

/**
 * The position a viewer that showed `index` of `opened` shows among `current`.
 */
const positionAfter = (opened: readonly ViewerImage[], index: number, current: readonly ViewerImage[]) => {
  return viewerPosition(
    {
      index: Option.some(index),
      key: keyAt(opened, index),
    },
    current,
  );
};

describe('Viewer place', () => {
  it('names the image at a position by its key', () => {
    assert.deepStrictEqual(keyAt(images('a', 'b'), 1), Option.some(imageKey(cardImage(imageCard('b')))));
  });

  it('names no image at a position without one', () => {
    assert.deepStrictEqual(keyAt(images('a'), 1), Option.none());
  });

  it('shows the image opened where images added before it moved it', () => {
    assert.deepStrictEqual(positionAfter(images('a', 'b'), 1, images('new', 'a', 'b')), Option.some(2));
  });

  it('shows the neighbour that takes the place of an image that left', () => {
    assert.deepStrictEqual(positionAfter(images('a', 'b', 'c'), 1, images('a', 'c')), Option.some(1));
  });

  it('shows the last image once the last one left', () => {
    assert.deepStrictEqual(positionAfter(images('a', 'b', 'c'), 2, images('a', 'b')), Option.some(1));
  });

  it('shows no position once no image is left, so the page closes the viewer', () => {
    assert.deepStrictEqual(positionAfter(images('a'), 0, []), Option.none());
  });

  it('shows the image a link names without a position shown before', () => {
    assert.deepStrictEqual(
      viewerPosition(
        {
          index: Option.none(),
          key: keyAt(images('b'), 0),
        },
        images('a', 'b'),
      ),
      Option.some(1),
    );
  });

  it('shows no position for a key not among the images without a position shown before', () => {
    assert.deepStrictEqual(
      viewerPosition(
        {
          index: Option.none(),
          key: Option.some(ImageKeySchema.make('gone')),
        },
        images('a'),
      ),
      Option.none(),
    );
  });
});
