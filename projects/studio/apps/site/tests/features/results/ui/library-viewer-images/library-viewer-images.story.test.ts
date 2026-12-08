import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesEvents, LibraryViewerImagesMessage } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { LibraryViewerImagesNoDeps, ReadPressTime, SetFavorite } from '#src/features/results/ui/library-viewer-images/library-viewer-images.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { VIEWING_FIRST } from '#tests/helpers/library-viewer-images-props.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The generation of the first image, the second of the viewer's.
 */
const FIRST = generationRef('draft', 'first');

/**
 * The key of {@link FIRST}.
 */
const FIRST_KEY = ImageKeySchema.make('draft-first');

/**
 * The viewer's props, open at its one image, which the image service failed.
 */
const FAILED_FIRST = {
  ...VIEWING_FIRST,
  images: [
    cardImage(
      imageCard('first', {
        status: 'Failed',
      }),
    ),
  ],
  shown: 0,
};

/**
 * {@link FIRST}, chosen a favorite.
 */
const MARKED = {
  ...FIRST,
  favoritedAt: DateTime.makeUnsafe('2026-01-01T00:00:00Z'),
};

describe('Library viewer images story', () => {
  it.effect('show the favorite chosen until its save is issued, and the failure of the save', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story.send(LibraryViewerImagesMessage.ClickedFavorite()).expectExact(
        ReadPressTime.make({
          ...FIRST,
          favorite: true,
        }),
      );

      assert.deepStrictEqual(story.model.choice, Option.some(true));

      story
        .resolve(
          ReadPressTime,
          LibraryViewerImagesMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        )
        .expectExact(SetFavorite.make(MARKED));

      assert.deepStrictEqual(story.model.choice, Option.none());

      story.resolve(
        SetFavorite,
        LibraryViewerImagesMessage.FailedSetFavorite({
          image: FIRST_KEY,
          message: 'Generation not found',
        }),
      );

      assert.deepStrictEqual(story.model.favoriteFailure, Option.some('Generation not found'));
    });
  });

  it.effect('ask first for a repeat of the image on screen, and hand it up to the viewer once confirmed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story.send(LibraryViewerImagesMessage.RequestedRepeatDetails()).expectNone();

      assert.isTrue(story.model.isRepeating);

      story
        .send(LibraryViewerImagesMessage.KeptRepeat())
        .send(LibraryViewerImagesMessage.ClickedConfirmRepeat())
        .expectNone()
        .send(LibraryViewerImagesMessage.RequestedRepeatDetails())
        .send(LibraryViewerImagesMessage.ClickedConfirmRepeat())
        .emitted(
          LibraryViewerImagesEvents.RequestedRepeat({
            generation: FIRST,
          }),
        );

      assert.isFalse(story.model.isRepeating);
    });
  });

  it.effect('listen for the viewer keys while open, and not on the stand-in of a page that loads or while its dialog is open', () => {
    return Effect.gen(function* () {
      const open = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      const loading = yield* Story.make(LibraryViewerImagesNoDeps, {
        ...VIEWING_FIRST,
        isPlaceholder: true,
      });

      const repeating = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);
      repeating.send(LibraryViewerImagesMessage.RequestedRepeatDetails());

      assert.deepStrictEqual([open.subscriptions.length, loading.subscriptions.length, repeating.subscriptions.length], [1, 0, 0]);
    });
  });

  it.effect('listen for the viewer keys again once the image on screen is another than the one whose repeat dialog was open', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story.send(LibraryViewerImagesMessage.RequestedRepeatDetails());
      assert.lengthOf(story.subscriptions, 0);

      story.props({
        ...VIEWING_FIRST,
        shown: 0,
      });

      assert.lengthOf(story.subscriptions, 1);

      story.send(LibraryViewerImagesMessage.ClickedConfirmRepeat()).expectNone();
    });
  });

  it.effect('hand the deletion of the image on screen up to the viewer', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story
        .send(LibraryViewerImagesMessage.ClickedDelete())
        .emitted(
          LibraryViewerImagesEvents.RequestedDelete({
            generation: FIRST,
          }),
        )
        .send(LibraryViewerImagesMessage.KeptImage())
        .emitted(LibraryViewerImagesEvents.KeptImage())
        .send(LibraryViewerImagesMessage.ClickedConfirmDelete())
        .emitted(LibraryViewerImagesEvents.ConfirmedDelete());
    });
  });

  it.effect('ask to close, and report the image their strip moves to, closing the Details sheet of the image they leave', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story
        .send(LibraryViewerImagesMessage.RequestedOpenDetails())
        .send(
          LibraryViewerImagesMessage.ShowedViewerImage({
            index: 0,
          }),
        )
        .emitted(
          LibraryViewerImagesEvents.Showed({
            index: 0,
          }),
        );

      assert.isFalse(story.model.isDetailsOpen);

      story.send(LibraryViewerImagesMessage.RequestedOpenDetails()).send(LibraryViewerImagesMessage.RequestedCloseViewer()).emitted(LibraryViewerImagesEvents.RequestedClose());

      assert.isFalse(story.model.isDetailsOpen);
    });
  });

  it.effect('step to the neighbouring image by its keys, closing the Details sheet, and to none beyond the first and the last', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story
        .send(
          LibraryViewerImagesMessage.RequestedStep({
            step: 1,
          }),
        )
        .expectNone()
        .send(LibraryViewerImagesMessage.RequestedOpenDetails())
        .send(
          LibraryViewerImagesMessage.RequestedStep({
            step: -1,
          }),
        )
        .emitted(
          LibraryViewerImagesEvents.Showed({
            index: 0,
          }),
        );

      assert.isFalse(story.model.isDetailsOpen);
    });
  });

  it.effect('open and close the Details sheet and download the original of the image on screen by their keys', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story.send(LibraryViewerImagesMessage.RequestedToggleDetails());

      assert.isTrue(story.model.isDetailsOpen);

      story.send(LibraryViewerImagesMessage.RequestedToggleDetails());

      assert.isFalse(story.model.isDetailsOpen);

      story.send(LibraryViewerImagesMessage.RequestedDownload()).expectHas(Router.Load).resolve(Router.Load, 'navigated');
    });
  });

  it.effect('offer neither a favorite, a download nor details for an image that did not finish', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, FAILED_FIRST);

      story.send(LibraryViewerImagesMessage.ClickedFavorite()).send(LibraryViewerImagesMessage.RequestedDownload()).send(LibraryViewerImagesMessage.RequestedToggleDetails()).expectNone();

      assert.isFalse(story.model.isDetailsOpen);
    });
  });
});
