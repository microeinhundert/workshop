// @vitest-environment happy-dom

import { Head } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator, Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { NOT_SELECTING } from '#src/features/results/model/library-selecting.ts';

import { LibraryPageMessage, LibraryPageModel } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/pages/library/library-page/library-page.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { FACTS, heading, link, READY_TILE, replacing, STATUS } from '#tests/helpers/library-page-fixtures.ts';
import { libraryAt, libraryScene, newest, NO_IMAGES, ONE_IMAGE, placedTile, searchedLibraryScene, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { patchedImage } from '#tests/helpers/patched-image.ts';

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * The listing's region while it loads.
 */
const BUSY = Locator.attr('aria-busy', 'true');

/**
 * The field of the words the library searches for.
 */
const SEARCH_FIELD = Locator.attr('name', 'search');

/**
 * The tile of the first image, the second of {@link TWO_IMAGES}.
 */
const FIRST_TILE = Locator.attr('href', '/results/draft/first');

describe('Library page scene', () => {
  describe('listing', () => {
    it.effect('announces the loading images over the stand-in tiles', () => {
      return Effect.gen(function* () {
        const scene = yield* libraryScene();

        scene
          .keepPending('images')
          .expect(STATUS)
          .toHaveText('Loading images')
          .expect(BUSY)
          .toExist()
          .expect(Locator.inside(BUSY, Locator.tag('button')))
          .toHaveCount(24)
          .expect(Locator.tag('img'))
          .toBeAbsent();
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
              heldQuery: {
                filter: 'favorites',
              },
              listed: 'once',
              opener: Option.none(),
              opening: 0,
              selecting: NOT_SELECTING,
              shownAt: Option.none(),
              zone: Option.none(),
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

        scene.loaded('favorites', NO_IMAGES).expect(heading('No favorites yet')).toExist().expect(link('Show all images')).toHaveAttribute('href', libraryPageHref({}));
      });
    });

    it.effect('shows the words it searches for in its search field', () => {
      return Effect.gen(function* () {
        const scene = yield* searchedLibraryScene('red coat');

        scene.loaded('images', ONE_IMAGE).expectMount(placedTile('none', 0)).expect(SEARCH_FIELD).toHaveValue('red coat');
      });
    });

    it.effect('tells a search no image matches, and leads back to every image', () => {
      return Effect.gen(function* () {
        const scene = yield* searchedLibraryScene('red coat');

        scene.loaded('images', NO_IMAGES).expect(heading('No matching images')).toExist().expect(link('Clear search')).toHaveAttribute('href', libraryPageHref({}));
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
          .toHaveAttribute(
            'href',
            libraryPageHref({
              cursor: OLDER,
              filter: 'favorites',
            }),
          );
      });
    });

    it.effect('keeps the page it held busy but live while the older images load', () => {
      return Effect.gen(function* () {
        const scene = yield* libraryScene();

        scene
          .loaded('images', ONE_IMAGE)
          .expectMount(placedTile('none', 0))
          .props(
            libraryAt({
              cursor: OLDER,
            }),
          )
          .keepPending('images')
          .expect(BUSY)
          .toExist()
          .expect(STATUS)
          .toHaveText('')
          .expect(Locator.inside(BUSY, READY_TILE))
          .toHaveAttribute('href', '/results/draft/first')
          .expect(Locator.attr('inert'))
          .toBeAbsent()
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

    it.effect('saves itself as never listed and without the tile that opened the viewer, so the page restored after Back draws in place', () => {
      return Effect.gen(function* () {
        const { restore } = LibraryPageNoDeps.definition;
        const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

        const saved = yield* Schema.decodeUnknownEffect(LibraryPageModel)(
          save(
            {
              heldQuery: {},
              listed: 'again',
              opener: Option.some({
                image: ImageKeySchema.make('a'),
                isClosing: true,
              }),
              opening: 0,
              selecting: NOT_SELECTING,
              shownAt: Option.some(0),
              zone: Option.none(),
            },
            newest(),
          ),
        );

        assert.deepStrictEqual([saved.listed, saved.opener, saved.shownAt], ['never', Option.none(), Option.some(0)]);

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
  });

  describe('viewer', () => {
    it.effect('names the image of the tile pressed in its address', () => {
      return Effect.gen(function* () {
        const scene = yield* libraryScene();

        scene
          .loaded('images', TWO_IMAGES)
          .expectMount(placedTile('none', 0))
          .expectMount(placedTile('none', 1))
          .click(Locator.attr('href', '/results/draft/first'))
          .resolve(patchedImage(newest().route, ImageKeySchema.make('draft-first')), 'navigated');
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
          .resolve(patchedImage(newest().route, ImageKeySchema.make('draft-first')), 'navigated');
        older
          .loaded('images', TWO_IMAGES)
          .expectMount(placedTile('none', 0))
          .expectMount(placedTile('none', 1))
          .props(
            libraryAt({
              cursor: OLDER,
            }),
          )
          .keepPending('images')
          .click(FIRST_TILE);
      });
    });

    it.effect('names no image in its address when it names one the listing does not hold', () => {
      return Effect.gen(function* () {
        const unlisted = yield* libraryScene(undefined, 'draft-gone');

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
          .resolve(patchedImage(newest(undefined, 'draft-gone').route, undefined), 'navigated');
      });
    });
  });
});
