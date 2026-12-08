import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Option } from 'effect';

import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { cardImage, cardImageIn, imageAddress, imageState, imageTileName, infoImage, infoImageIn, memberImage, resultTitle, slideId, slidePosition } from '#src/features/results/model/viewer-image.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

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

  it('names a dated tile by its place among the images, so tiles made in the same minute have different names', () => {
    const image = cardImage(
      imageCard('a', {
        created: '2026-11-18T20:00:00Z',
      }),
    );

    assert.deepStrictEqual([imageTileName(image, 1), imageTileName(image, 2)], ['Open Image from Nov 18, 2026, 8:00 PM UTC, image 1', 'Open Image from Nov 18, 2026, 8:00 PM UTC, image 2']);
  });

  it('labels a card’s image by the day and moment in the viewer’s zone', () => {
    const card = imageCard('a', {
      created: '2026-11-19T02:31:00Z',
    });

    const image = cardImageIn(Option.some(NEW_YORK))(card);

    assertSome(image.day, 'Nov 18, 2026');
    assert.strictEqual(image.label, 'Image from Nov 18, 2026, 9:31 PM EST');
  });

  it('titles a result page by the moment its image was made in the viewer’s zone', () => {
    const info = {
      ...finishedResult(generationRef('draft', 'job')),
      created: DateTime.makeUnsafe('2026-11-19T02:31:00Z'),
    };

    assert.deepStrictEqual([resultTitle(info, Option.some(NEW_YORK)), resultTitle(info, Option.none())], ['Image from Nov 18, 2026, 9:31 PM EST', 'Image from Nov 19, 2026, 2:31 AM UTC']);
  });

  it('shows a result page image under the day it was made in the viewer’s zone, with its group', () => {
    const info: typeof ResultInfoSchema.Type = {
      ...finishedResult(generationRef('draft', 'job')),
      created: DateTime.makeUnsafe('2026-11-19T02:31:00Z'),
      lineage: [
        {
          relation: 'group',
          url: '/groups/draft/group',
        },
      ],
    };

    const image = infoImageIn(Option.some(NEW_YORK))(info);

    assertSome(image.day, 'Nov 18, 2026');
    assertSome(image.group, '/groups/draft/group');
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
        return imageTileName(cardImage(card), 1);
      },
    );

    assert.deepStrictEqual(names, ['Open Image from Nov 18, 2026, 8:00 PM UTC, image 1', 'Open Image from Nov 18, 2026, 8:00 PM UTC, image 1, Generating', "Open Image from Nov 18, 2026, 8:00 PM UTC, image 1, Didn't finish"]);
  });

  it('names each slide by its image and counts its place among the slides from one', () => {
    assert.strictEqual(slideId(cardImage(imageCard('job'))), 'slide-draft-job');
    assertSome(slidePosition(0, 3), '1 of 3');
  });

  it('has no place to count among a single slide', () => {
    assertNone(slidePosition(0, 1));
  });

  it("shows an image's own page as the viewer's address, and none past the images", () => {
    const images = [cardImage(imageCard('first')), cardImage(imageCard('second'))];

    assertSome(imageAddress(images, 1), '/results/draft/second');
    assertNone(imageAddress(images, 2));
  });
});
