import { assert, describe, it } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Option, Schema } from 'effect';

import { changedBusy, deletedSelected, isSelectionBusy, type LibrarySelecting, LibrarySelectingSchema, NOT_SELECTING, pressedImage, selectedKeys, toggledSelecting } from '#src/features/results/model/library-selecting.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { cardImage } from '#tests/helpers/card-image.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The key of the first image of the examples.
 */
const FIRST = ImageKeySchema.make('draft-first');

/**
 * The key of the second image of the examples.
 */
const SECOND = ImageKeySchema.make('draft-second');

/**
 * The listing of the examples: the first image, ready.
 */
const IMAGES = [cardImage(imageCard('first'))];

/**
 * The page selecting the images of the keys.
 */
const selecting = (keys: readonly (typeof FIRST)[]) => {
  return LibrarySelectingSchema.cases.Selecting.make({
    keys,
  });
};

/**
 * The page while a run of the images of the keys is in flight.
 */
const running = (keys: readonly (typeof FIRST)[]) => {
  return LibrarySelectingSchema.cases.Running.make({
    keys,
  });
};

/**
 * What can happen to the page's selecting, by name.
 */
const EVENTS = LookupTable.make({
  deleted: deletedSelected([FIRST]),
  ended: changedBusy(false),
  pressed: pressedImage(IMAGES, 0),
  started: changedBusy(true),
  toggled: toggledSelecting,
});

/**
 * One of the events of the page's selecting.
 */
const EventSchema = Schema.Literals(['deleted', 'ended', 'pressed', 'started', 'toggled']);

describe('Library selecting', () => {
  it('starts selecting with no image and stops on the next press of Select', () => {
    assert.deepStrictEqual([toggledSelecting(NOT_SELECTING), toggledSelecting(selecting([FIRST]))], [selecting([]), NOT_SELECTING]);
  });

  it('keeps selecting while a run is in flight, so Select cannot cut it off', () => {
    assert.deepStrictEqual(toggledSelecting(running([FIRST])), running([FIRST]));
  });

  it('follows the bar into a run and out of it, keeping the images selected', () => {
    assert.deepStrictEqual([changedBusy(true)(selecting([FIRST])), changedBusy(false)(running([FIRST]))], [running([FIRST]), selecting([FIRST])]);
  });

  it('toggles the image pressed while it selects', () => {
    assert.deepStrictEqual([pressedImage(IMAGES, 0)(selecting([])), pressedImage(IMAGES, 0)(selecting([FIRST])), pressedImage(IMAGES, 0)(NOT_SELECTING)], [selecting([FIRST]), selecting([]), NOT_SELECTING]);
  });

  it('keeps selected what a deletion did not delete, and stops selecting once none is left', () => {
    assert.deepStrictEqual([deletedSelected([FIRST])(selecting([FIRST, SECOND])), deletedSelected([FIRST, SECOND])(selecting([FIRST, SECOND]))], [selecting([SECOND]), NOT_SELECTING]);
  });

  it.prop(
    'has no run and no selected image while the page does not select, whatever happens',
    {
      events: Schema.Array(Schema.Literals(['deleted', 'ended', 'pressed', 'started'])),
    },
    ({ events }) => {
      const reached = Array.reduce(events, NOT_SELECTING, (state: LibrarySelecting, event) => {
        return EVENTS.get(event)(state);
      });

      assert.deepStrictEqual([reached, isSelectionBusy(reached), selectedKeys(reached)], [NOT_SELECTING, false, Option.none()]);
    },
  );

  it.prop(
    'is busy exactly while a run is in flight',
    {
      events: Schema.Array(EventSchema),
      start: LibrarySelectingSchema,
    },
    ({ events, start }) => {
      const reached = Array.reduce(events, start, (state: LibrarySelecting, event) => {
        return EVENTS.get(event)(state);
      });

      assert.strictEqual(isSelectionBusy(reached), LibrarySelectingSchema.guards.Running(reached));
    },
  );
});
