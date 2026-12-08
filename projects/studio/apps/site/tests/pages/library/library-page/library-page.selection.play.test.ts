// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { pageLayer } from '#tests/helpers/library-page-fixtures.ts';
import { libraryPageAnswering, newest, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The button that starts and, pressed again, ends selecting images.
 */
const SELECT = HtmlLocator.role('button', {
  name: 'Select',
});

/**
 * The bar of the selection.
 */
const BAR = HtmlLocator.role('toolbar', {
  name: 'Selected images',
});

/**
 * What the bar says of the images selected.
 */
const SUMMARY = Locator.inside(BAR, HtmlLocator.role('status'));

/**
 * The tiles that are selectable, once the page selects images.
 */
const CHECKBOXES = Locator.attr('role', 'checkbox');

/**
 * The tile of the first image, the second of {@link TWO_IMAGES}.
 */
const FIRST_TILE = Locator.attr('href', '/results/draft/first');

/**
 * The tile of the newer image, the first of {@link TWO_IMAGES}.
 */
const NEWER_TILE = Locator.attr('href', '/results/draft/newer');

/**
 * The button of the bar that ends selecting.
 */
const DONE = HtmlLocator.role('button', {
  name: 'Done',
});

describe('Library page selection play', () => {
  layer(pageLayer)('selecting', (it) => {
    it.effect('shows its bar once selecting starts, and ends selecting with Done', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest());

        yield* play.expect(BAR).toBeAbsent();
        yield* play.click(SELECT);
        yield* play.expect(SUMMARY).toHaveText('Select images');
        yield* play.expect(CHECKBOXES).toHaveCount(2);
        yield* play.click(DONE);
        yield* play.expect(BAR).toBeAbsent();
        yield* play.expect(CHECKBOXES).toBeAbsent();
      });
    });

    it.effect('selects and unselects the tiles pressed instead of opening them', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest());

        yield* play.click(SELECT);
        yield* play.click(FIRST_TILE);
        yield* play.expect(SUMMARY).toHaveText('1 image selected');
        yield* play.expect(FIRST_TILE).toHaveAttribute('aria-checked', 'true');
        yield* play.expect(NEWER_TILE).toHaveAttribute('aria-checked', 'false');
        yield* play.click(NEWER_TILE);
        yield* play.expect(SUMMARY).toHaveText('2 images selected');
        yield* play.click(FIRST_TILE);
        yield* play.expect(SUMMARY).toHaveText('1 image selected');
        yield* play.expect(FIRST_TILE).toHaveAttribute('aria-checked', 'false');
      });
    });

    it.effect('leaves an image that is not ready unselected, as it has no original to download', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(
          libraryPageAnswering(
            Effect.succeed({
              ...TWO_IMAGES,
              generations: [
                imageCard('newer', {
                  status: 'Generating',
                }),
              ],
            }),
          ),
          newest(),
        );

        yield* play.click(SELECT);
        yield* play.click(Locator.attr('data-state', 'generating'));
        yield* play.expect(SUMMARY).toHaveText('Select images');
      });
    });
  });
});
