// @vitest-environment happy-dom
import { Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesEvents, LibraryViewerImagesMessage } from '#src/features/results/ui/library-viewer/library-viewer-images-messages.ts';
import { restoredViewerImages } from '#src/features/results/ui/library-viewer/library-viewer-images-state.ts';
import { LibraryViewerImagesNoDeps, ReadPressTime, SetFavorite } from '#src/features/results/ui/library-viewer/library-viewer-images.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { VIEWING_FIRST } from '#tests/helpers/library-viewer-images-props.ts';

/**
 * The generation of the first image, the second of the viewer's.
 */
const FIRST = generationRef('draft', 'first');

/**
 * The key of {@link FIRST}.
 */
const FIRST_KEY = ImageKeySchema.make('draft-first');

/**
 * {@link FIRST}, chosen a favorite.
 */
const MARKED = {
  ...FIRST,
  favoritedAt: DateTime.makeUnsafe('2026-01-01T00:00:00Z'),
};

layer(TestHost.layer())('Library viewer images', (it) => {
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

  it.effect('hand the repeat and the deletion of the image on screen up to the viewer', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      story
        .send(LibraryViewerImagesMessage.RequestedRepeatDetails())
        .emitted(
          LibraryViewerImagesEvents.RequestedRepeat({
            generation: FIRST,
          }),
        )
        .send(LibraryViewerImagesMessage.ClickedDelete())
        .emitted(
          LibraryViewerImagesEvents.RequestedDelete({
            generation: FIRST,
          }),
        )
        .send(LibraryViewerImagesMessage.ClickedKeepImage())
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

  it('save for history neither a pending favorite nor its failure nor an open sheet', () => {
    const restored = restoredViewerImages({
      choice: Option.some(true),
      favoriteFailure: Option.some('Generation not found'),
      isDetailsOpen: true,
      subject: Option.some(FIRST_KEY),
    });

    assert.deepStrictEqual(restored, {
      choice: Option.none(),
      favoriteFailure: Option.none(),
      isDetailsOpen: false,
      subject: Option.some(FIRST_KEY),
    });
  });
});
