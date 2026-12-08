import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { downloadFileName, pressedSelection, remainingSelection, selectedGenerations, selectionSummary, toggledSelecting, toggledSelection, unfinishedNotice } from '#src/features/results/model/image-selection.ts';
import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The key of the first image of {@link IMAGES}.
 */
const FIRST = ImageKeySchema.make('draft-first');

/**
 * The key of the second image of {@link IMAGES}.
 */
const SECOND = ImageKeySchema.make('draft-second');

/**
 * The key of the third image of {@link IMAGES}.
 */
const THIRD = ImageKeySchema.make('draft-third');

/**
 * Three listed images, newest first.
 */
const IMAGES = Array.map(['third', 'second', 'first'], (requestId) => {
  return cardImage(imageCard(requestId));
});

describe('Image selection', () => {
  it('selects an image that is not selected and unselects one that is', () => {
    assert.deepStrictEqual(toggledSelection([FIRST], SECOND), [FIRST, SECOND]);
    assert.deepStrictEqual(toggledSelection([FIRST, SECOND], FIRST), [SECOND]);
  });

  it('addresses the selected images that the listing still holds, in the listing’s order', () => {
    const gone = ImageKeySchema.make('draft-gone');

    assert.deepStrictEqual(selectedGenerations(IMAGES, [FIRST, gone, THIRD]), [
      {
        draftId: DraftIdSchema.make('draft'),
        requestId: RequestIdSchema.make('third'),
      },
      {
        draftId: DraftIdSchema.make('draft'),
        requestId: RequestIdSchema.make('first'),
      },
    ]);
  });

  it('toggles the image at the position pressed, unless it is not ready or none is there', () => {
    const images = [
      cardImage(imageCard('first')),
      cardImage(
        imageCard('second', {
          status: 'Generating',
        }),
      ),
    ];

    assert.deepStrictEqual(pressedSelection([], images, 0), [FIRST]);
    assert.deepStrictEqual(pressedSelection([FIRST], images, 0), []);
    assert.deepStrictEqual(pressedSelection([FIRST], images, 1), [FIRST]);
    assert.deepStrictEqual(pressedSelection([FIRST], images, 2), [FIRST]);
  });

  it('starts selecting with nothing selected, and ends it, and keeps selected what a deletion did not delete, those it could not delete and those it never addressed', () => {
    assert.deepStrictEqual(toggledSelecting(Option.none()), Option.some([]));
    assert.deepStrictEqual(toggledSelecting(Option.some([FIRST])), Option.none());
    assert.deepStrictEqual(remainingSelection([FIRST, SECOND], [FIRST, SECOND]), Option.none());
    assert.deepStrictEqual(remainingSelection([FIRST, SECOND, THIRD], [FIRST]), Option.some([SECOND, THIRD]));
  });

  it('counts the selection in words', () => {
    assert.strictEqual(selectionSummary(0), 'Select images');
    assert.strictEqual(selectionSummary(1), '1 image selected');
    assert.strictEqual(selectionSummary(3), '3 images selected');
    assert.deepStrictEqual(unfinishedNotice(0, 'deleted'), Option.none());
    assert.deepStrictEqual(unfinishedNotice(1, 'deleted'), Option.some('1 image could not be deleted.'));
    assert.deepStrictEqual(unfinishedNotice(2, 'downloaded'), Option.some('2 images could not be downloaded.'));
  });

  it('names a downloaded file after its generation and the type of its bytes, a JPEG when the type is unknown', () => {
    const generation = {
      draftId: DraftIdSchema.make('draft'),
      requestId: RequestIdSchema.make('first'),
    };

    assert.strictEqual(downloadFileName(generation, 'image/png'), 'studio-draft-first.png');
    assert.strictEqual(downloadFileName(generation, 'application/x-unknown'), 'studio-draft-first.jpg');
  });
});
