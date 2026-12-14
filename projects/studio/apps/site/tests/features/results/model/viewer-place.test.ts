import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import {
  closedViewer,
  closingViewer,
  FRESH_VIEWER_MEMORY,
  keyAt,
  openedViewer,
  openedViewerAt,
  openerOf,
  replacedViewerImage,
  shownViewerAt,
  viewerPlace,
  viewerPosition,
} from '#src/features/results/model/viewer-place.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { cardImage } from '#tests/helpers/card-image.ts';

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

  it('names the image that opened the viewer with the opening it was kept for and whether the viewer is closing', () => {
    const image = ImageKeySchema.make('a');

    assert.deepStrictEqual(
      openerOf({
        opener: Option.some({
          image,
          isClosing: true,
        }),
        opening: 3,
      }),
      Option.some({
        image,
        isClosing: true,
        opening: 3,
      }),
    );
  });

  it('names no opener once the page forgot the tile that opened the viewer', () => {
    assert.deepStrictEqual(
      openerOf({
        opener: Option.none(),
        opening: 3,
      }),
      Option.none(),
    );
  });

  it('places the viewer at the image its address names and the position it last showed', () => {
    const image = ImageKeySchema.make('a');

    assert.deepStrictEqual(
      viewerPlace(
        {
          image,
        },
        {
          shownAt: Option.some(3),
        },
      ),
      {
        index: Option.some(3),
        key: Option.some(image),
      },
    );
  });

  it('opens the viewer at the position of the image its address names', () => {
    const shown = images('a', 'b');

    assert.deepStrictEqual(
      openedViewer(
        {
          index: Option.none(),
          key: keyAt(shown, 1),
        },
        {
          images: shown,
        },
      ),
      {
        images: shown,
        open: true,
        shown: 1,
      },
    );
  });

  it('keeps the viewer closed, at the position it last showed, while its address names no image', () => {
    const shown = images('a', 'b');

    assert.deepStrictEqual(
      openedViewer(
        {
          index: Option.some(1),
          key: Option.none(),
        },
        {
          images: shown,
        },
      ),
      {
        images: shown,
        open: false,
        shown: 1,
      },
    );
  });

  it('closes the viewer once none of its images is left', () => {
    assert.deepStrictEqual(
      openedViewer(
        {
          index: Option.some(0),
          key: keyAt(images('a'), 0),
        },
        {
          images: [],
        },
      ),
      {
        images: [],
        open: false,
        shown: 0,
      },
    );
  });

  it('keeps the tile of the image that opened the viewer drawn, as a new request, and shows its position', () => {
    const image = ImageKeySchema.make('a');

    assert.deepStrictEqual(openedViewerAt(FRESH_VIEWER_MEMORY, image, 2), {
      opener: Option.some({
        image,
        isClosing: false,
      }),
      opening: 1,
      shownAt: Option.some(2),
    });
  });

  it('asks again to keep the opener tile in range once the image the address names was replaced', () => {
    const opened = openedViewerAt(FRESH_VIEWER_MEMORY, ImageKeySchema.make('a'), 2);

    assert.deepStrictEqual(replacedViewerImage(opened), {
      ...opened,
      opening: 2,
    });
  });

  it('marks the opener tile as closing, as a new request, once the viewer is asked to close', () => {
    const image = ImageKeySchema.make('a');

    assert.deepStrictEqual(closingViewer(openedViewerAt(FRESH_VIEWER_MEMORY, image, 2)), {
      opener: Option.some({
        image,
        isClosing: true,
      }),
      opening: 2,
      shownAt: Option.some(2),
    });
  });

  it('counts a close asked of a viewer without an opener tile as a new request', () => {
    assert.deepStrictEqual(closingViewer(FRESH_VIEWER_MEMORY), {
      ...FRESH_VIEWER_MEMORY,
      opening: 1,
    });
  });

  it('forgets the opener tile once the close has played out, at the position last shown', () => {
    const closing = closingViewer(openedViewerAt(FRESH_VIEWER_MEMORY, ImageKeySchema.make('a'), 2));

    assert.deepStrictEqual(closedViewer(closing), {
      opener: Option.none(),
      opening: 2,
      shownAt: Option.some(2),
    });
  });

  it('shows the position the viewer moved to, as a new request, with the same opener tile', () => {
    const opened = openedViewerAt(FRESH_VIEWER_MEMORY, ImageKeySchema.make('a'), 2);

    assert.deepStrictEqual(shownViewerAt(opened, 3), {
      opener: opened.opener,
      opening: 2,
      shownAt: Option.some(3),
    });
  });
});
