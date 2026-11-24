import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { openViewer, viewerStart } from '#src/features/results/model/viewer-start.ts';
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
  it('opens at the image the viewer was opened at', () => {
    const shown = images('a', 'b', 'c');

    assert.deepStrictEqual(viewerStart(Option.some(openViewer(shown, 1)), shown), Option.some(1));
  });

  it('shows the last image when deletions end the list before the opened one', () => {
    const opened = openViewer(images('a', 'b', 'c'), 2);

    assert.deepStrictEqual(viewerStart(Option.some(opened), images('a', 'b')), Option.some(1));
  });

  it('closes once no images are left', () => {
    const opened = openViewer(images('a'), 0);

    assert.deepStrictEqual(viewerStart(Option.some(opened), []), Option.none());
  });

  it('stays closed when the list fills again with other images', () => {
    const opened = openViewer(images('a'), 0);

    assert.deepStrictEqual(viewerStart(Option.some(opened), images('new')), Option.none());
  });

  it('stays closed while it was not opened', () => {
    assert.deepStrictEqual(viewerStart(Option.none(), images('a')), Option.none());
  });
});
