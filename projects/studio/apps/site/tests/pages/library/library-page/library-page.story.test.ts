// @vitest-environment happy-dom

import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { LibraryPageMessage } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/pages/library/library-page/library-page.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { replacing } from '#tests/helpers/library-page-fixtures.ts';
import { newest, NO_IMAGES, ONE_IMAGE, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { patchedImage } from '#tests/helpers/patched-image.ts';

describe('Library page viewer story', () => {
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
