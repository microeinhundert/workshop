// @vitest-environment happy-dom

import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { TileHost } from '#tests/helpers/image-tile-fixtures.ts';

/**
 * The tile, whichever element it is.
 */
const TILE = Locator.attr('data-state');

/**
 * How often the host saw the tile open its image.
 */
const OPENED = Locator.tag('output');

layer(TestHost.layer())('Image tile play', (it) => {
  it.effect('opens the image in place on a plain click', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(TileHost, {
        enter: 'none',
        image: 'ready',
      });

      yield* play.click(TILE);
      yield* play.expect(OPENED).toHaveText('Opened 1 times');
    });
  });

  it.effect("leaves a modified click on a linked tile to the browser, so it opens the image's page as asked", () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(TileHost, {
        enter: 'none',
        image: 'ready',
      });

      yield* play.fire(TILE, 'click', {
        alt: false,
        button: 0,
        ctrl: false,
        meta: true,
        shift: false,
      });
      yield* play.expectIgnored();
      yield* play.expect(OPENED).toHaveText('Opened 0 times');
    });
  });
});
