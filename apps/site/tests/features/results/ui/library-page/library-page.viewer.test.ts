// @vitest-environment happy-dom
import { Subscription } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Option } from 'effect';

import { cardImage, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryPageEvents, LibraryPageMessage, LibraryPageNoDeps } from '#src/features/results/ui/library-page/library-page.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { libraryPageAnswering, libraryScene, newest, NO_IMAGES, ONE_IMAGE, placedTile, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The arrow named `name`, a link.
 */
const arrow = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

/**
 * The key of the Subscription that replaces the image `named` in the address by `follower`, or by none.
 */
const replacing = (named: string, follower: null | string) => {
  return Subscription.keyOf('replaced-image', [named, follower]);
};

/**
 * The tile of the first image, the second of {@link TWO_IMAGES}.
 */
const FIRST_TILE = Locator.attr('href', '/results/draft/first');

/**
 * The image viewer's dialog.
 */
const VIEWER = HtmlLocator.role('dialog', {
  name: 'Image viewer',
});

/**
 * The viewer's slide of the first image, the second of {@link TWO_IMAGES}.
 */
const FIRST_SLIDE = Locator.attr('id', 'slide-draft-first');

/**
 * The tiles of the ready images.
 */
const READY_TILES = Locator.attr('data-state', 'ready');

/**
 * The test host, with the Studio RPC client the viewer's commands issue through.
 */
const pageLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

layer(pageLayer)('Library page viewer', (it) => {
  it.effect('asks for the image of the tile pressed in its address and opens the viewer at the image the address names', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .click(Locator.attr('href', '/results/draft/first'))
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        );

      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), {
        ...newest(),
        image: ImageKeySchema.make('draft-first'),
      });

      yield* play.expect(VIEWER).toExist();
      yield* play.expect(FIRST_SLIDE).toHaveAttribute('aria-label', `${cardImage(imageCard('first')).label}, 2 of 2`);
      yield* play.expect(arrow('Next image')).toBeAbsent();
    });
  });

  it.effect('opens a tile of the page it holds while that page is fetched again, but not while another page loads', () => {
    return Effect.gen(function* () {
      const refetched = yield* libraryScene();
      const older = yield* libraryScene();

      refetched
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .loaded('images', TWO_IMAGES, {
          waiting: true,
        })
        .click(FIRST_TILE)
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        );
      older
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .props({
          query: {
            cursor: ListingCursorSchema.make('older'),
          },
        })
        .keepPending('images')
        .click(FIRST_TILE);
    });
  });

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

  it.effect('opens the viewer at the image its address names as the page mounts, and leaves it closed for an image not listed', () => {
    return Effect.gen(function* () {
      const opened = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), {
        ...newest(),
        image: ImageKeySchema.make('draft-first'),
      });

      const unlistedPlay = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), {
        ...newest(),
        image: ImageKeySchema.make('draft-gone'),
      });

      const unlisted = yield* libraryScene(undefined, 'draft-gone');

      yield* opened.expect(VIEWER).toExist();
      yield* unlistedPlay.expect(READY_TILES).toHaveCount(2);
      yield* unlistedPlay.expect(VIEWER).toBeAbsent();
      unlisted
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .subscription(
          replacing('draft-gone', null),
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
