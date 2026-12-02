import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { lightboxPicture } from '#src/features/snapshots/model/snapshot-lightbox-picture.ts';
import { commonsSnapshotDetail, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The gallery's record of the snapshot shown.
 */
const CARD = Option.some(commonsSnapshotTakenOn(1, '2025-03-14'));

describe('Snapshot lightbox picture', () => {
  it('draws the thumbnail the grid loaded until the detail has loaded', () => {
    assert.deepStrictEqual(
      lightboxPicture({
        card: CARD,
        detail: Option.none(),
      }),
      Option.some({
        alt: 'Photo 1',
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/640px-Photo_1.jpg',
      }),
    );
  });

  it('draws the large preview once the detail has loaded', () => {
    assert.deepStrictEqual(
      lightboxPicture({
        card: CARD,
        detail: Option.some(commonsSnapshotDetail(1)),
      }),
      Option.some({
        alt: 'Photo 1',
        src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/1600px-Photo_1.jpg',
      }),
    );
  });

  it('draws the large preview of a linked snapshot the gallery does not hold', () => {
    assert.deepStrictEqual(
      Option.map(
        lightboxPicture({
          card: Option.none(),
          detail: Option.some(commonsSnapshotDetail(1)),
        }),
        (picture) => {
          return picture.alt;
        },
      ),
      Option.some('Photo 1'),
    );
  });

  it('draws nothing while neither the gallery nor the detail has the snapshot', () => {
    assert.deepStrictEqual(
      lightboxPicture({
        card: Option.none(),
        detail: Option.none(),
      }),
      Option.none(),
    );
  });
});
