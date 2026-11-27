// @vitest-environment happy-dom
import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { Array, Effect, Option } from 'effect';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import type { LibraryFilter, LibraryQuery } from '#src/features/generations/model/library-query.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { LibraryPageMessage, LibraryPageNoDeps, type LibraryPageProps } from '#src/features/results/ui/library-page/library-page.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

import topbar from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * A page of one ready image.
 */
const ONE_IMAGE: ListingPage = {
  generations: [imageCard('first')],
  nextCursor: Option.none(),
};

/**
 * The page of {@link ONE_IMAGE} once a newer image joined it.
 */
const TWO_IMAGES: ListingPage = {
  generations: [imageCard('newer'), imageCard('first')],
  nextCursor: Option.none(),
};

/**
 * A page that lists no image.
 */
const NO_IMAGES: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
};

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * The page's props for the newest images of the given filter.
 */
const newest = (filter?: LibraryFilter): typeof LibraryPageProps.Type => {
  return {
    query: Option.match(Option.fromUndefinedOr(filter), {
      onNone: (): LibraryQuery => {
        return {};
      },
      onSome: (shown) => {
        return {
          filter: shown,
        };
      },
    }),
  };
};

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
 * A failed listing.
 */
const UNLISTED: Effect.Effect<ListingPage, OperationError> = Effect.fail(
  OperationError.make({
    message: 'Studio could not list the images',
  }),
);

/**
 * The library page with both listings answered by the given fetch, each page marked with the listing it came from.
 */
const libraryPageAnswering = (fetch: Effect.Effect<ListingPage, OperationError>, favorites: Effect.Effect<ListingPage, OperationError> = fetch) => {
  return LibraryPageNoDeps.pipe(
    Component.provide([
      ListImages.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
      ListFavorites.toLayer(
        Effect.succeed(() => {
          return favorites;
        }),
      ),
    ]),
  );
};

/**
 * The motion of a tile entering as `enter` says at `index` of the listing.
 */
const placedTile = (enter: 'none' | 'rise', index: number) => {
  return Motion.Animate({
    enter,
    isLeaving: false,
    layout: String(index),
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

layer(TestHost.layer())('Library page', (it) => {
  it.effect('announces the loading images over the stand-in tiles', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.never), newest());

      yield* play.expect(STATUS).toHaveText('Loading images');
      yield* play.expect(BUSY).toExist();
      yield* play.expect(Locator.tag('button')).toHaveCount(24);
      yield* play.expect(Locator.tag('img')).toBeAbsent();
    });
  });

  it.effect('lists the loaded images by day, each linking to its page, under the count and the filter switch', () => {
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

  it.effect('lists only the favorites under the favorites filter', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(UNLISTED, Effect.succeed(TWO_IMAGES)), newest('favorites'));

      yield* play.expect(READY_TILE).toHaveCount(2);
      yield* play.expect(FACTS).toHaveText('2 images');
      yield* play.expect(link('Favorites')).toHaveAttribute('aria-current', 'page');
      assert.strictEqual(play.root.head().title, 'Favorites');
    });
  });

  it.effect('invites a first composition when the library lists no image', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(NO_IMAGES)), newest());

      yield* play.expect(heading('Your library starts here')).toExist();
      yield* play.expect(FACTS).toHaveText('0 images');
      yield* play.expect(link('Show all images')).toBeAbsent();
    });
  });

  it.effect('points the empty favorites back to every image', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(NO_IMAGES)), newest('favorites'));

      yield* play.expect(heading('No favorites yet')).toExist();
      yield* play.expect(link('Show all images')).toHaveAttribute('href', libraryPageHref(undefined));
    });
  });

  it.effect('links on to the older images of its filter when more follow', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        libraryPageAnswering(
          Effect.succeed({
            ...ONE_IMAGE,
            nextCursor: Option.some(OLDER),
          }),
        ),
        newest('favorites'),
      );

      yield* play.expect(link('Older')).toHaveAttribute('href', libraryPageHref('favorites', OLDER));
    });
  });

  it.effect('shows why the images could not be listed', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(UNLISTED), newest());

      yield* play.expect(HtmlLocator.role('alert')).toHaveText('Studio could not list the images');
    });
  });

  it.effect('draws the first page shown in place and lets an image that joins it rise into place', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryPageNoDeps, newest());

      const standIns = Array.reduce(Array.range(0, 23), scene, (steps, index) => {
        return steps.expectMount(placedTile('none', index));
      });

      standIns.loaded('images', ONE_IMAGE).expectMount(placedTile('none', 0)).loaded('images', TWO_IMAGES).expectMount(placedTile('rise', 0));
    });
  });

  it.effect('remembers the position of the image opened last', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryPageNoDeps, newest());

      story.loaded('images', TWO_IMAGES).send(
        LibraryPageMessage.OpenedImage({
          index: 1,
        }),
      );

      assert.deepStrictEqual(story.model.opened, Option.some(1));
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
