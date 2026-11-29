// @vitest-environment happy-dom
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryPageMessage } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/pages/library/library-page/library-page.ts';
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
