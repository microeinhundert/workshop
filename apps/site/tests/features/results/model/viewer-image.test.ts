import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Option } from 'effect';

import { cardImage, imageAddress, imageState, imageTileName, infoImage, memberImage, slideId, slidePosition } from '#src/features/results/model/viewer-image.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';

describe('Viewer image', () => {
  it('shows a ready card under the moment it was made with its preview, its day and its page', () => {
    const image = cardImage(
      imageCard('job', {
        created: '2026-11-18T20:00:00Z',
      }),
    );

    assert.strictEqual(image.label, 'Image from Nov 18, 2026, 8:00 PM UTC');
    assertSome(image.imageUrl, '/image/draft/job');
    assertSome(image.day, 'Nov 18, 2026');
    assertSome(image.viewUrl, '/results/draft/job');
  });

  it('tells the moment and the day of a card made late in the evening in UTC', () => {
    const image = cardImage(
      imageCard('job', {
        created: '2026-11-18T23:05:00Z',
      }),
    );

    assert.strictEqual(image.label, 'Image from Nov 18, 2026, 11:05 PM UTC');
    assertSome(image.day, 'Nov 18, 2026');
  });

  it('shows no preview of a card that is not ready yet', () => {
    assertNone(
      cardImage(
        imageCard('job', {
          status: 'Generating',
        }),
      ).imageUrl,
    );
  });

  it('shows a group member under its number without a day or a page of its own', () => {
    const image = memberImage({
      draftId: DraftIdSchema.make('draft'),
      error: Option.none(),
      imageUrl: '/image/draft/member',
      index: 1,
      requestId: RequestIdSchema.make('member'),
      status: 'Ready',
    });

    assert.strictEqual(image.label, 'Image 1');
    assertSome(image.imageUrl, '/image/draft/member');
    assertNone(image.day);
    assertNone(image.viewUrl);
  });

  it('shows a result page image as ready at its preview', () => {
    const info = finishedResult(generationRef('draft', 'job'));
    const image = infoImage(info);

    assert.strictEqual(imageState(image), 'ready');
    assertSome(image.imageUrl, info.previewUrl);
  });

  it('tells a ready, a generating and a failed image apart', () => {
    const states = Array.map(
      [
        imageCard('a'),
        imageCard('b', {
          status: 'Submitting',
        }),
        imageCard('c', {
          status: 'Generating',
        }),
        imageCard('d', {
          status: 'Failed',
        }),
      ],
      (card) => {
        return imageState(cardImage(card));
      },
    );

    assert.deepStrictEqual(states, ['ready', 'generating', 'generating', 'failed']);
  });

  it('names a tile for opening its image and for what its overlay says', () => {
    const names = Array.map(
      [
        imageCard('a', {
          created: '2026-11-18T20:00:00Z',
        }),
        imageCard('b', {
          created: '2026-11-18T20:00:00Z',
          status: 'Generating',
        }),
        imageCard('c', {
          created: '2026-11-18T20:00:00Z',
          status: 'Failed',
        }),
      ],
      (card) => {
        return imageTileName(cardImage(card));
      },
    );

    assert.deepStrictEqual(names, [
      'Open Image from Nov 18, 2026, 8:00 PM UTC',
      'Open Image from Nov 18, 2026, 8:00 PM UTC, Generating',
      "Open Image from Nov 18, 2026, 8:00 PM UTC, Didn't finish",
    ]);
  });

  it('names each slide by its image and counts its place among the slides from one', () => {
    assert.strictEqual(slideId(cardImage(imageCard('job'))), 'slide-draft-job');
    assert.strictEqual(slidePosition(0, 3), '1 of 3');
  });

  it("shows an image's own page as the viewer's address, and none past the images", () => {
    const images = [cardImage(imageCard('first')), cardImage(imageCard('second'))];

    assertSome(imageAddress(images, 1), '/results/draft/second');
    assertNone(imageAddress(images, 2));
  });
});
