import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { showImage, viewerStart } from '#src/features/results/model/viewer-start.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The viewer images of cards with the given request IDs, in order.
 */
const images = (...requestIds: readonly string[]) => {
  return Array.map(requestIds, (requestId) => {
    return cardImage(imageCard(requestId));
  });
};

describe('Viewer start', () => {
  it('shows the image the viewer was opened at', () => {
    const shown = images('a', 'b', 'c');

    assert.deepStrictEqual(viewerStart(showImage(shown, 1), shown), Option.some(1));
  });

  it('keeps the shown image in view when a newer image is added above it', () => {
    const opened = showImage(images('a', 'b', 'c'), 1);

    assert.deepStrictEqual(viewerStart(opened, images('new', 'a', 'b', 'c')), Option.some(2));
  });

  it('keeps the shown image in view when an image before it is removed', () => {
    const opened = showImage(images('a', 'b', 'c'), 2);

    assert.deepStrictEqual(viewerStart(opened, images('b', 'c')), Option.some(1));
  });

  it('shows the next image once the shown one is deleted', () => {
    const opened = showImage(images('a', 'b', 'c'), 1);

    assert.deepStrictEqual(viewerStart(opened, images('new', 'a', 'c')), Option.some(2));
  });

  it('shows the one before once the last image is deleted', () => {
    const opened = showImage(images('a', 'b', 'c'), 2);

    assert.deepStrictEqual(viewerStart(opened, images('a', 'b')), Option.some(1));
  });

  it('closes once no images are left', () => {
    assert.deepStrictEqual(viewerStart(showImage(images('a'), 0), []), Option.none());
  });

  it('stays closed when the list fills again with other images', () => {
    assert.deepStrictEqual(viewerStart(showImage(images('a'), 0), images('new')), Option.none());
  });

  it('tells apart images of different drafts that share a request ID', () => {
    const shown = Array.map(['first', 'second'], (draftId) => {
      return cardImage({
        ...imageCard('request-1'),
        draftId: DraftIdSchema.make(draftId),
      });
    });

    assert.deepStrictEqual(viewerStart(showImage(shown, 1), shown), Option.some(1));
  });

  it('stays closed while it was not opened', () => {
    assert.deepStrictEqual(viewerStart(Option.none(), images('a')), Option.none());
  });

  it('opens at no image outside the list', () => {
    assert.deepStrictEqual(showImage(images('a'), 3), Option.none());
  });
});
