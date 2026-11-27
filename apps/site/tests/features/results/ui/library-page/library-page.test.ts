// @vitest-environment happy-dom
import { Head } from '@effect/ui';
import { HtmlLocator, HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { Effect, Option, Schema } from 'effect';

import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryPageMessage, LibraryPageModel, LibraryPageNoDeps } from '#src/features/results/ui/library-page/library-page.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { libraryPageAnswering, libraryScene, newest, NO_IMAGES, ONE_IMAGE, placedTile, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

import topbar from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * The heading of the given name.
 */
const heading = (name: string) => {
  return HtmlLocator.role('heading', {
    name,
  });
};

/**
 * The link of the given name.
 */
const link = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

/**
 * The listing's loading announcement.
 */
const STATUS = HtmlLocator.role('status');

/**
 * The page header's facts: the image count.
 */
const FACTS = Locator.attr('class', topbar.facts);

/**
 * The listing's region while it loads.
 */
const BUSY = Locator.attr('aria-busy', 'true');

/**
 * The tile of a ready image.
 */
const READY_TILE = Locator.attr('data-state', 'ready');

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

layer(TestHost.layer())('Library page', (it) => {
  it.effect('announces the loading images over the stand-in tiles', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene.keepPending('images').expect(STATUS).toHaveText('Loading images').expect(BUSY).toExist().expect(Locator.tag('button')).toHaveCount(24).expect(Locator.tag('img')).toBeAbsent();
    });
  });

  it.effect('lists the images its query answers with by day, each linking to its page, under the count, the filter switch and its title', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(ONE_IMAGE)), newest());

      yield* play.expect(STATUS).toHaveText('');
      yield* play.expect(READY_TILE).toHaveAttribute('href', '/results/draft/first');
      yield* play.expect(FACTS).toHaveText('1 image');
      yield* play.expect(heading('Library')).toExist();
      yield* play.expect(link('All')).toHaveAttribute('aria-current', 'page');
      assert.strictEqual(play.root.head().title, 'Library');
    });
  });

  it.effect('lists only the favorites under the favorites filter, titled Favorites', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene('favorites');

      scene.loaded('favorites', TWO_IMAGES).expectMount(placedTile('none', 0)).expectMount(placedTile('none', 1)).expect(READY_TILE).toHaveCount(2).expect(FACTS).toHaveText('2 images').expect(link('Favorites')).toHaveAttribute('aria-current', 'page');

      assert.deepStrictEqual(
        Story.head(
          LibraryPageNoDeps,
          LibraryPageModel.make({
            listed: 'once',
            opened: Option.none(),
            viewing: false,
          }),
          newest('favorites'),
        ),
        [Head.title('Favorites')],
      );
    });
  });

  it.effect('invites a first composition when the library lists no image', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene.loaded('images', NO_IMAGES).expect(heading('Your library starts here')).toExist().expect(FACTS).toHaveText('0 images').expect(link('Show all images')).toBeAbsent();
    });
  });

  it.effect('points the empty favorites back to every image', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene('favorites');

      scene.loaded('favorites', NO_IMAGES).expect(heading('No favorites yet')).toExist().expect(link('Show all images')).toHaveAttribute('href', libraryPageHref(undefined));
    });
  });

  it.effect('links on to the older images of its filter when more follow', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene('favorites');

      scene
        .loaded('favorites', {
          ...ONE_IMAGE,
          nextCursor: Option.some(OLDER),
        })
        .expectMount(placedTile('none', 0))
        .expect(link('Older'))
        .toHaveAttribute('href', libraryPageHref('favorites', OLDER));
    });
  });

  it.effect('keeps the page it held, busy and announced, while the older images load', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene
        .loaded('images', ONE_IMAGE)
        .expectMount(placedTile('none', 0))
        .props({
          query: {
            cursor: OLDER,
          },
        })
        .keepPending('images')
        .expect(BUSY)
        .toExist()
        .expect(STATUS)
        .toHaveText('Loading images')
        .expect(Locator.inside(Locator.attr('inert'), READY_TILE))
        .toHaveAttribute('href', '/results/draft/first')
        .expect(FACTS)
        .toHaveText('1 image');
    });
  });

  it.effect('shows why the images could not be listed', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene
        .loadFailed(
          'images',
          OperationError.make({
            message: 'Studio could not list the images',
          }),
        )
        .expect(HtmlLocator.role('alert'))
        .toHaveText('Studio could not list the images');
    });
  });

  it.effect('draws the first page shown in place and lets an image that joins it rise into place', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene.loaded('images', ONE_IMAGE).expectMount(placedTile('none', 0)).loaded('images', TWO_IMAGES).expectMount(placedTile('rise', 0));
    });
  });

  it.effect('saves itself as never listed and closed, so the page restored after Back draws in place without the viewer', () => {
    return Effect.gen(function* () {
      const { restore } = LibraryPageNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(LibraryPageModel)(
        save(
          {
            listed: 'again',
            opened: Option.some({
              index: 0,
              key: 'first',
            }),
            viewing: true,
          },
          newest(),
        ),
      );

      assert.deepStrictEqual([saved.listed, saved.viewing], ['never', false]);

      const scene = yield* libraryScene();

      scene
        .given(saved, {
          images: ONE_IMAGE,
        })
        .expectMount(placedTile('none', 0))
        .loaded('images', ONE_IMAGE)
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0));
    });
  });

  it.effect('opens the viewer at the tile pressed and follows the image its strip moves to', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene
        .loaded('images', TWO_IMAGES)
        .expectMount(placedTile('none', 0))
        .expectMount(placedTile('none', 1))
        .click(Locator.attr('href', '/results/draft/first'))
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
        .mounted(Slides.FollowSlides, 0)
        .expectMount(zoom(true))
        .expectMount(zoom(false))
        .expect(arrow('Next image'))
        .toHaveAttribute('href', '#slide-draft-first');
    });
  });

  it.effect('keeps the place of the image shown and closes the viewer when asked', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story
        .loaded('images', TWO_IMAGES)
        .send(
          LibraryPageMessage.OpenedImage({
            index: 1,
          }),
        )
        .send(
          LibraryPageMessage.ShowedImage({
            index: 0,
          }),
        );

      const shown = story.model;

      story.send(LibraryPageMessage.ClosedViewer());

      assert.deepStrictEqual(
        [shown.opened, shown.viewing, story.model.viewing],
        [
          Option.some({
            index: 0,
            key: 'draft-newer',
          }),
          true,
          false,
        ],
      );
    });
  });

  it.effect('passes every accessibility check, loading, loaded and empty', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(libraryPageAnswering(Effect.never), newest());
      const loaded = yield* ssr(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest());
      const empty = yield* ssr(libraryPageAnswering(Effect.succeed(NO_IMAGES)), newest('favorites'));

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
