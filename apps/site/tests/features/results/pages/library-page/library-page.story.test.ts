// @vitest-environment happy-dom
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryPageEvents, LibraryPageMessage } from '#src/features/results/pages/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/features/results/pages/library-page/library-page.ts';
import { replacing } from '#tests/helpers/library-page-fixtures.ts';
import { newest, NO_IMAGES, ONE_IMAGE, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';

describe('Library page viewer story', () => {
  it.effect('asks its address to follow the image its strip moves to and to name none once the viewer closes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, {
        ...newest(),
        image: ImageKeySchema.make('draft-first'),
      });

      story
        .loaded('images', TWO_IMAGES)
        .send(
          LibraryPageMessage.ShowedViewer({
            index: 0,
          }),
        )
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: ImageKeySchema.make('draft-newer'),
          }),
        )
        .send(LibraryPageMessage.RequestedCloseViewer())
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: undefined,
          }),
        );

      assert.deepStrictEqual(story.model.shownAt, Option.some(0));
    });
  });

  it.effect('asks for no image as its strip moves while its viewer is closed', () => {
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
      const story = yield* Story.make(LibraryPageNoDeps, {
        ...newest(),
        image: ImageKeySchema.make('draft-newer'),
      });

      story
        .loaded('images', TWO_IMAGES)
        .loaded('images', ONE_IMAGE)
        .subscription(
          replacing('draft-newer', 'draft-first'),
          LibraryPageMessage.ReplacedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .props({
          ...newest(),
          image: ImageKeySchema.make('draft-first'),
        })
        .loaded('images', NO_IMAGES)
        .subscription(
          replacing('draft-first', null),
          LibraryPageMessage.ReplacedImage({
            image: undefined,
          }),
        )
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: undefined,
          }),
        );
    });
  });
});
