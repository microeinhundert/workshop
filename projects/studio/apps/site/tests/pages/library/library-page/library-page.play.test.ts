// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { FACTS, heading, link, pageLayer, READY_TILE, STATUS } from '#tests/helpers/library-page-fixtures.ts';
import { libraryAt, libraryPageAnswering, newest, ONE_IMAGE, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { AddressHistory, studioAppRecording } from '#tests/helpers/studio-app-at.ts';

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
 * The props of the library page on the second page of the favorites.
 */
const SECOND_PAGE_OF_FAVORITES = libraryAt({
  cursor: ListingCursorSchema.make('older'),
  filter: 'favorites',
  search: LibrarySearchSchema.make('red coat'),
});

/**
 * The field of the words the library searches for.
 */
const SEARCH_FIELD = Locator.attr('name', 'search');

/**
 * The form of the search.
 */
const SEARCH_FORM = HtmlLocator.role('search');

/**
 * The tiles of the ready images.
 */
const READY_TILES = Locator.attr('data-state', 'ready');

describe('Library page play', () => {
  layer(pageLayer)('listing', (it) => {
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
  });

  layer(pageLayer)('viewer', (it) => {
    it.effect('opens the viewer at the image its address names', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest(undefined, 'draft-first'));

        yield* play.expect(VIEWER).toExist();
        yield* play.expect(FIRST_SLIDE).toHaveAttribute('aria-label', `${cardImage(imageCard('first')).label}, 2 of 2`);
        yield* play.expect(arrow('Next image')).toBeAbsent();
      });
    });

    it.effect('opens the viewer at the image its address names as the page mounts, and leaves it closed for an image not listed', () => {
      return Effect.gen(function* () {
        const opened = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest(undefined, 'draft-first'));

        const unlistedPlay = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest(undefined, 'draft-gone'));

        yield* opened.expect(VIEWER).toExist();
        yield* unlistedPlay.expect(READY_TILES).toHaveCount(2);
        yield* unlistedPlay.expect(VIEWER).toBeAbsent();
      });
    });
  });

  layer(studioAppRecording('/library?filter=favorites'))('address', (it) => {
    it.effect('writes the image of the tile pressed into its address, keeping the rest of its search', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest('favorites'));

        yield* play.click(Locator.attr('href', '/results/draft/first'));
        yield* settledRuns(play.root.pending);

        const addressHistory = yield* AddressHistory;

        assert.deepStrictEqual(addressHistory.entries(), ['/library?filter=favorites&image=draft-first']);
      });
    });
  });

  layer(studioAppRecording('/library?cursor=older&filter=favorites&search=red%20coat'))('search', (it) => {
    it.effect('writes the words in the search field into its address, back at the newest images and keeping the filter', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(ONE_IMAGE)), SECOND_PAGE_OF_FAVORITES);

        yield* play.expect(SEARCH_FIELD).toHaveValue('red coat');
        yield* play.submit(SEARCH_FORM);
        yield* settledRuns(play.root.pending);

        const addressHistory = yield* AddressHistory;

        assert.deepStrictEqual(addressHistory.entries(), ['/library?cursor=older&filter=favorites&search=red%20coat', '/library?search=red%20coat&filter=favorites']);
      });
    });
  });

  layer(studioAppRecording('/library?cursor=older&filter=favorites'))('empty search', (it) => {
    it.effect('leaves the search out of its address when the search field is empty', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(
          libraryPageAnswering(Effect.succeed(ONE_IMAGE)),
          libraryAt({
            cursor: ListingCursorSchema.make('older'),
            filter: 'favorites',
          }),
        );

        yield* play.submit(SEARCH_FORM);
        yield* settledRuns(play.root.pending);

        const addressHistory = yield* AddressHistory;

        assert.deepStrictEqual(addressHistory.entries(), ['/library?cursor=older&filter=favorites', '/library?filter=favorites']);
      });
    });
  });
});
