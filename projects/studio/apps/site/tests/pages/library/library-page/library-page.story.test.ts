// @vitest-environment happy-dom

import { Component, Query } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { LibrarySelectingSchema, NOT_SELECTING } from '#src/features/results/model/library-selecting.ts';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { RetryLibrary } from '#src/pages/library/library-page/library-page-commands.ts';
import { LibraryPageMessage, resolvedZone } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/pages/library/library-page/library-page.ts';
import { VIEWER_ZONE_SUBSCRIPTION } from '#src/shared/client/viewer-zone.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { replacing } from '#tests/helpers/library-page-fixtures.ts';
import { newest, NO_IMAGES, ONE_IMAGE, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { patchedImage } from '#tests/helpers/patched-image.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

/**
 * The failure of a listing.
 */
const FAILURE = OperationError.make({
  message: 'Studio could not list the images',
});

describe('Library page viewer story', () => {
  it.effect('issues nothing on "Try again" while the failed listing loads again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story
        .loadFailed('images', FAILURE, {
          waiting: true,
        })
        .send(LibraryPageMessage.ClickedRetry());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('keeps selecting while a download or a deletion runs, so Select cannot cut it off', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story.keepPending('images').send(LibraryPageMessage.ToggledSelecting());

      assert.deepStrictEqual(
        story.model.selecting,
        LibrarySelectingSchema.cases.Selecting.make({
          keys: [],
        }),
      );

      story
        .send(
          LibraryPageMessage.ChangedBusySelected({
            isBusy: true,
          }),
        )
        .send(LibraryPageMessage.ToggledSelecting());

      assert.deepStrictEqual(
        story.model.selecting,
        LibrarySelectingSchema.cases.Running.make({
          keys: [],
        }),
      );

      story.send(
        LibraryPageMessage.ChangedBusySelected({
          isBusy: false,
        }),
      );

      story.send(LibraryPageMessage.ToggledSelecting());

      assert.deepStrictEqual(story.model.selecting, NOT_SELECTING);
    });
  });

  it.effect('stops selecting when its selection bar fails, so a failed run cannot hold the page in selecting', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story
        .keepPending('images')
        .send(LibraryPageMessage.ToggledSelecting())
        .send(
          LibraryPageMessage.ChangedBusySelected({
            isBusy: true,
          }),
        )
        .send(LibraryPageMessage.FailedSelection());

      assert.deepStrictEqual(story.model.selecting, NOT_SELECTING);
    });
  });

  it.effect('keeps the viewer’s time zone once the browser tells it', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story.keepPending('images').subscription(VIEWER_ZONE_SUBSCRIPTION, resolvedZone(NEW_YORK));

      assert.deepStrictEqual(story.model.zone, Option.some(NEW_YORK));
    });
  });

  it.effect('loads again the entry of the listing its filter shows once the failed listing settled', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest('favorites'));

      const retry = RetryLibrary.make({
        filter: 'favorites',
      });

      story.loadFailed('favorites', FAILURE).send(LibraryPageMessage.ClickedRetry()).expectExact(retry).resolve(RetryLibrary, Component.noop);

      assert.deepStrictEqual([Query.invalidatesEntry(retry, ListFavorites, {}), Query.invalidatesEntry(retry, ListImages, {})], [true, false]);
    });
  });

  it.effect('writes into its address the image its strip moves to, and no image once the viewer closes', () => {
    return Effect.gen(function* () {
      const props = newest(undefined, 'draft-first');
      const story = yield* Story.make(LibraryPageNoDeps, props);

      story
        .loaded('images', TWO_IMAGES)
        .send(
          LibraryPageMessage.ShowedViewer({
            index: 0,
          }),
        )
        .resolve(patchedImage(props.route, ImageKeySchema.make('draft-newer')), 'navigated')
        .send(LibraryPageMessage.RequestedCloseViewer())
        .resolve(patchedImage(props.route, undefined), 'navigated');

      assert.deepStrictEqual(story.model.shownAt, Option.some(0));
    });
  });

  it.effect('counts each opening, move and close request of its viewer, and forgets the tile that opened it once its close played out', () => {
    return Effect.gen(function* () {
      const props = newest();
      const story = yield* Story.make(LibraryPageNoDeps, props);

      story.loaded('images', TWO_IMAGES).send(
        LibraryPageMessage.OpenedImage({
          index: 0,
        }),
      );

      const opened = [story.model.opening, story.model.opener];

      story.resolve(patchedImage(props.route, ImageKeySchema.make('draft-newer')), 'navigated').send(
        LibraryPageMessage.ReplacedImage({
          image: ImageKeySchema.make('draft-first'),
        }),
      );

      const replaced = story.model.opening;

      story.resolve(patchedImage(props.route, ImageKeySchema.make('draft-first')), 'navigated').send(LibraryPageMessage.RequestedCloseViewer());

      const closing = [story.model.opening, story.model.opener];

      story.resolve(patchedImage(props.route, undefined), 'navigated').send(LibraryPageMessage.ClosedViewer());

      const draftNewer = ImageKeySchema.make('draft-newer');

      assert.deepStrictEqual(
        [opened, replaced, closing, story.model.opener],
        [
          [
            1,
            Option.some({
              image: draftNewer,
              isClosing: false,
            }),
          ],
          2,
          [
            3,
            Option.some({
              image: draftNewer,
              isClosing: true,
            }),
          ],
          Option.none(),
        ],
      );
    });
  });

  it.effect('forgets the tile that opened its viewer once its close played out, when the viewer was asked to close before it showed an image', () => {
    return Effect.gen(function* () {
      const props = newest();
      const story = yield* Story.make(LibraryPageNoDeps, props);

      story
        .loaded('images', TWO_IMAGES)
        .send(
          LibraryPageMessage.OpenedImage({
            index: 0,
          }),
        )
        .resolve(patchedImage(props.route, ImageKeySchema.make('draft-newer')), 'navigated')
        .send(LibraryPageMessage.RequestedCloseViewer())
        .resolve(patchedImage(props.route, undefined), 'navigated')
        .send(LibraryPageMessage.ClosedViewer());

      assert.deepStrictEqual(story.model.opener, Option.none());
    });
  });

  it.effect('writes no image into its address as its strip moves while its viewer is closed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story.loaded('images', TWO_IMAGES).send(
        LibraryPageMessage.ShowedViewer({
          index: 0,
        }),
      );

      assert.deepStrictEqual(story.current.emitted, []);
    });
  });

  it.effect('moves its address to the neighbour of an image that left the listing, and clears it once the listing empties', () => {
    return Effect.gen(function* () {
      const named = newest(undefined, 'draft-newer');
      const replaced = newest(undefined, 'draft-first');
      const story = yield* Story.make(LibraryPageNoDeps, named);

      story
        .loaded('images', TWO_IMAGES)
        .loaded('images', ONE_IMAGE)
        .subscription(
          replacing('draft-newer', 'draft-first'),
          LibraryPageMessage.ReplacedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .resolve(patchedImage(named.route, ImageKeySchema.make('draft-first')), 'navigated')
        .props(replaced)
        .loaded('images', NO_IMAGES)
        .subscription(
          replacing('draft-first', null),
          LibraryPageMessage.ReplacedImage({
            image: undefined,
          }),
        )
        .resolve(patchedImage(replaced.route, undefined), 'navigated');
    });
  });
});
