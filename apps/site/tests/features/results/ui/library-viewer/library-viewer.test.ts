// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { BUSY, failedFor, IDLE } from '@studio/ui/lib/mutation-progress.ts';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { DateTime, Effect, Option } from 'effect';

import { cardImage, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { DeleteGeneration, MintRequestId, ReadPressTime, RepeatGeneration, SetFavorite } from '#src/features/results/ui/library-viewer/library-viewer-commands.ts';
import { LibraryViewerEvents, LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { restoredViewer } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { LibraryViewerNoDeps } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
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
 * The request ID the repeat of {@link FIRST} was minted.
 */
const INTENT = RequestIdSchema.make('intent');

/**
 * The repeat of {@link FIRST} under {@link INTENT}.
 */
const REPEAT = RepeatGeneration.make({
  ...FIRST,
  repeatRequestId: INTENT,
});

/**
 * The generation the repeat of {@link FIRST} submitted.
 */
const REPEATED = generationRef('draft', 'repeated');

/**
 * {@link FIRST}, chosen a favorite.
 */
const MARKED = {
  ...FIRST,
  favoritedAt: DateTime.makeUnsafe('2026-01-01T00:00:00Z'),
};

/**
 * The viewer's props, open at the image at `shown` of the newer image and the first.
 */
const viewing = (shown: number) => {
  return {
    images: [cardImage(imageCard('newer')), cardImage(imageCard('first'))],
    isPlaceholder: false,
    isWaiting: false,
    open: true,
    shown,
  };
};

/**
 * The image viewer's dialog.
 */
const VIEWER = HtmlLocator.role('dialog', {
  name: 'Image viewer',
});

/**
 * The button of the given name.
 */
const button = (name: string) => {
  return HtmlLocator.role('button', {
    name,
  });
};

/**
 * The zoom of a viewer slide, on screen or off it.
 */
const zoom = (isShown: boolean) => {
  return TrackZoomGestures({
    isShown,
  });
};

layer(TestHost.layer())('Library viewer', (it) => {
  it.effect('opens at the image shown, with its star, its Details sheet and its Delete button', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerNoDeps, viewing(1));

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .expect(VIEWER)
        .toExist()
        .expect(Locator.attr('id', 'slide-draft-first'))
        .toHaveAttribute('aria-label', `${cardImage(imageCard('first')).label}, 2 of 2`)
        .expect(button('Add to favorites'))
        .toExist()
        .expect(button('Details'))
        .toExist()
        .expect(button('Delete'))
        .toExist();
    });
  });

  it.effect('submits a repeat under the request ID it mints, ignores another while it runs and reuses the ID on a retry', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, viewing(1));

      story
        .send(LibraryViewerMessage.RequestedRepeatDetails())
        .expectExact(MintRequestId.make(FIRST))
        .resolve(
          MintRequestId,
          LibraryViewerMessage.CompletedMintRequestId({
            generation: FIRST,
            requestId: INTENT,
          }),
        )
        .send(LibraryViewerMessage.RequestedRepeatDetails())
        .expectExact(REPEAT)
        .resolve(
          REPEAT,
          LibraryViewerMessage.FailedRepeatGeneration({
            image: FIRST_KEY,
            message: 'The Worker broke.',
          }),
        );

      assert.deepStrictEqual([story.model.submission, story.model.requestId], [failedFor('The Worker broke.'), Option.some(INTENT)]);

      story
        .send(LibraryViewerMessage.RequestedRepeatDetails())
        .expectExact(REPEAT)
        .resolve(
          REPEAT,
          LibraryViewerMessage.SucceededRepeatGeneration({
            image: FIRST_KEY,
            repeated: REPEATED,
          }),
        );

      assert.deepStrictEqual([story.model.submission, story.model.requestId, story.model.repeated], [IDLE, Option.none(), Option.some(REPEATED)]);
    });
  });

  it.effect('drops the answer of a repeat once another image is on screen, whose actions start fresh', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, viewing(1));

      story
        .send(LibraryViewerMessage.RequestedRepeatDetails())
        .resolve(
          MintRequestId,
          LibraryViewerMessage.CompletedMintRequestId({
            generation: FIRST,
            requestId: INTENT,
          }),
        )
        .props(viewing(0))
        .send(LibraryViewerMessage.RequestedOpenDetails())
        .resolve(
          REPEAT,
          LibraryViewerMessage.SucceededRepeatGeneration({
            image: FIRST_KEY,
            repeated: REPEATED,
          }),
        );

      assert.deepStrictEqual([story.model.subject, story.model.submission, story.model.repeated, story.model.isDetailsOpen], [Option.some(ImageKeySchema.make('draft-newer')), IDLE, Option.none(), true]);
    });
  });

  it.effect('shows the favorite chosen until its save is issued, and the failure of the save', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, viewing(1));

      story.send(LibraryViewerMessage.ClickedFavorite()).expectExact(
        ReadPressTime.make({
          ...FIRST,
          favorite: true,
        }),
      );

      assert.deepStrictEqual(story.model.choice, Option.some(true));

      story
        .resolve(
          ReadPressTime,
          LibraryViewerMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        )
        .expectExact(SetFavorite.make(MARKED));

      assert.deepStrictEqual(story.model.choice, Option.none());

      story.resolve(
        SetFavorite,
        LibraryViewerMessage.FailedSetFavorite({
          image: FIRST_KEY,
          message: 'Generation not found',
        }),
      );

      assert.deepStrictEqual(story.model.favoriteFailure, Option.some('Generation not found'));
    });
  });

  it.effect('deletes the image on screen once confirmed, keeping the dialog while the deletion runs and its target once it closes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, viewing(1));

      story.send(LibraryViewerMessage.ClickedDelete()).send(LibraryViewerMessage.ClickedConfirmDelete()).send(LibraryViewerMessage.ClickedKeepImage()).send(LibraryViewerMessage.ClickedConfirmDelete()).expectExact(DeleteGeneration.make(FIRST));

      assert.deepStrictEqual([story.model.isDeleting, story.model.deletionProgress], [true, BUSY]);

      story.resolve(
        DeleteGeneration,
        LibraryViewerMessage.FailedDeleteGeneration({
          message: 'Generation not found',
        }),
      );

      assert.deepStrictEqual(story.model.deletionProgress, failedFor('Generation not found'));

      story.send(LibraryViewerMessage.ClickedConfirmDelete()).resolve(DeleteGeneration, LibraryViewerMessage.SucceededDeleteGeneration()).send(LibraryViewerMessage.ClickedConfirmDelete()).expectNone();

      assert.deepStrictEqual([story.model.isDeleting, story.model.deletionProgress, story.model.deletion], [false, IDLE, Option.some(FIRST)]);
    });
  });

  it.effect('asks to close, and reports the image its strip moves to, closing the Details sheet of the image it leaves', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, viewing(1));

      story
        .send(LibraryViewerMessage.RequestedOpenDetails())
        .send(
          LibraryViewerMessage.ShowedViewerImage({
            index: 0,
          }),
        )
        .emitted(
          LibraryViewerEvents.Showed({
            index: 0,
          }),
        );

      assert.isFalse(story.model.isDetailsOpen);

      story.send(LibraryViewerMessage.RequestedOpenDetails()).send(LibraryViewerMessage.RequestedCloseViewer()).emitted(LibraryViewerEvents.RequestedClose());

      assert.isFalse(story.model.isDetailsOpen);
    });
  });

  it('saves for history neither a save, a repeat or a deletion in flight nor an open dialog or sheet, keeping the repeat request ID', () => {
    const restored = restoredViewer({
      choice: Option.some(true),
      deletion: Option.some(FIRST),
      deletionProgress: BUSY,
      favoriteFailure: Option.some('Generation not found'),
      isDeleting: true,
      isDetailsOpen: true,
      repeated: Option.some(REPEATED),
      requestId: Option.some(INTENT),
      subject: Option.some(FIRST_KEY),
      submission: BUSY,
    });

    assert.deepStrictEqual(restored, {
      choice: Option.none(),
      deletion: Option.some(FIRST),
      deletionProgress: IDLE,
      favoriteFailure: Option.none(),
      isDeleting: false,
      isDetailsOpen: false,
      repeated: Option.some(REPEATED),
      requestId: Option.some(INTENT),
      subject: Option.some(FIRST_KEY),
      submission: IDLE,
    });
  });
});
