// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { GridHost, IMAGES } from '#tests/helpers/image-grid-fixtures.ts';

layer(TestHost.layer())('Image grid play', (it) => {
  it.effect('opens the image at its place in the whole grid', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(GridHost, {
        byDay: true,
        listing: 'few',
      });

      yield* play.click(
        HtmlLocator.role('link', {
          name: `Open ${IMAGES[2]?.label ?? ''}, image 3`,
        }),
      );

      yield* play.expect(Locator.tag('output')).toHaveText('Opened image 2');
    });
  });
});
