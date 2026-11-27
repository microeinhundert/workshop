// @vitest-environment happy-dom
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { Effect, Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryPageEvents, LibraryPageMessage, LibraryPageNoDeps } from '#src/features/results/ui/library-page/library-page.ts';
import { libraryScene, newest, NO_IMAGES, ONE_IMAGE, placedTile, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The arrow named `name`, a link.
 */
const arrow = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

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
 * The zoom of a viewer slide, on screen or off it.
 */
const zoom = (isShown: boolean) => {
  return TrackZoomGestures({
    isShown,
  });
};

layer(TestHost.layer())('Library page viewer', (it) => {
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
            image: 'draft-first',
          }),
        )
        .props({
          ...newest(),
          image: 'draft-first',
        })
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .expect(VIEWER)
        .toExist()
        .expect(FIRST_SLIDE)
        .toHaveAttribute('aria-label', `${cardImage(imageCard('first')).label}, 2 of 2`)
        .expect(arrow('Next image'))
        .toBeAbsent();
    });
  });

  it.effect('asks its address to follow the image its strip moves to and to name none once the viewer closes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, {
        ...newest(),
        image: 'draft-first',
      });

      story
        .loaded('images', TWO_IMAGES)
        .send(
          LibraryPageMessage.ShowedImage({
            index: 0,
          }),
        )
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: 'draft-newer',
          }),
        )
        .send(LibraryPageMessage.ClosedViewer())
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
        LibraryPageMessage.ShowedImage({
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
        image: 'draft-newer',
      });

      story
        .loaded('images', TWO_IMAGES)
        .loaded('images', ONE_IMAGE)
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: 'draft-first',
          }),
        )
        .props({
          ...newest(),
          image: 'draft-first',
        })
        .loaded('images', NO_IMAGES)
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: undefined,
          }),
        );
    });
  });

  it.effect('opens the viewer at the image its address names as the page mounts, and leaves it closed for an image not listed', () => {
    return Effect.gen(function* () {
      const opened = yield* libraryScene(undefined, 'draft-first');
      const unlisted = yield* libraryScene(undefined, 'draft-gone');

      opened
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .expect(VIEWER)
        .toExist();
      unlisted
        .loaded('images', TWO_IMAGES)
        .emitted(
          LibraryPageEvents.RequestedImage({
            image: undefined,
          }),
        )
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .expect(VIEWER)
        .toBeAbsent();
    });
  });
});
