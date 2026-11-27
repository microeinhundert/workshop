import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { cardImage, imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { placeAt, viewerPosition } from '#src/features/results/model/viewer-place.ts';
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
 * The position a viewer opened at `index` of `opened` shows among `current`.
 */
const positionAfter = (opened: readonly ViewerImage[], index: number, current: readonly ViewerImage[]) => {
  return viewerPosition(placeAt(opened, index), current);
};

describe('Viewer place', () => {
  it('places the viewer at the key and position of the image opened', () => {
    const shown = images('a', 'b');

    assert.deepStrictEqual(
      placeAt(shown, 1),
      Option.some({
        index: 1,
        key: imageKey(cardImage(imageCard('b'))),
      }),
    );
  });

  it('places the viewer nowhere at a position without an image', () => {
    assert.deepStrictEqual(placeAt(images('a'), 1), Option.none());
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

  it('shows no position for a viewer never opened', () => {
    assert.deepStrictEqual(viewerPosition(Option.none(), images('a')), Option.none());
  });
});
