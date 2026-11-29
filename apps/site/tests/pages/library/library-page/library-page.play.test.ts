// @vitest-environment happy-dom
import { Router } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { FACTS, heading, link, pageLayer, READY_TILE, STATUS } from '#tests/helpers/library-page-fixtures.ts';
import { libraryPageAnswering, newest, ONE_IMAGE, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { studioAppOn } from '#tests/helpers/studio-app-at.ts';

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
 * The history of the Router the address play's page writes its search into, at the favorites.
 */
const ADDRESS_HISTORY = Router.memoryHistory('/library?filter=favorites');

/**
 * The tiles of the ready images.
 */
const READY_TILES = Locator.attr('data-state', 'ready');

layer(pageLayer)('Library page play', (it) => {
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

layer(pageLayer)('Library page viewer play', (it) => {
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

layer(studioAppOn(ADDRESS_HISTORY))('Library page address play', (it) => {
  it.effect('writes the image of the tile pressed into its address, keeping the rest of its search', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest('favorites'));

      yield* play.click(Locator.attr('href', '/results/draft/first'));
      yield* settledRuns(play.root.pending);

      assert.deepStrictEqual(ADDRESS_HISTORY.entries(), ['/library?filter=favorites&image=draft-first']);
    });
  });
});
