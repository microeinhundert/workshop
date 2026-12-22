import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, READING_WIDTHS } from '@microeinhundert/docs/testing';
import { Array, Effect, pipe } from 'effect';
import type { Locator } from 'playwright';

import { DEMO_TIMEOUT, landingPage } from '#tests/helpers/landing-page.ts';

/**
 * The most room a panel leaves below its requests, in CSS pixels: its own padding.
 */
const MOST_ROOM_BELOW = 24;

/**
 * How a panel of the demo is laid out: how much of its requests is cut at its side, how tall it is and how much room it
 * leaves below the last request.
 */
const panelLayout = (stop: Locator) => {
  return Effect.promise(() => {
    return stop.evaluate((panel) => {
      const requests = panel.querySelector('[role=group]');
      const { bottom, height } = panel.getBoundingClientRect();

      return {
        cut: (requests?.scrollWidth ?? 0) - (requests?.clientWidth ?? 0),
        height,
        room: bottom - (requests?.lastElementChild?.getBoundingClientRect().bottom ?? 0),
      };
    });
  });
};

// The live clock, so that the page's own timeouts run.
layer(builtSiteLayer, {
  excludeTestServices: true,
})('The panels of the demo on the built landing page', (it) => {
  it.effect.each(READING_WIDTHS)(
    'shows every stop in a panel of one height with no empty room below its requests, none of them cut, at $width px',
    ({ width }) => {
      return Effect.gen(function* () {
        const page = yield* landingPage(width);

        const stops = yield* Effect.promise(() => {
          return page.locator('[role=tabpanel]').all();
        });

        const panels = yield* Effect.forEach(stops, panelLayout, {
          concurrency: 1,
        });

        const heights = pipe(
          panels,
          Array.map(({ height }) => {
            return height;
          }),
          Array.dedupe,
        );

        assert.deepStrictEqual(
          Array.map(panels, ({ cut, room }) => {
            return {
              isCut: cut > 0,
              isEmptyBelow: room > MOST_ROOM_BELOW,
            };
          }),
          Array.replicate(
            {
              isCut: false,
              isEmptyBelow: false,
            },
            4,
          ),
        );
        assert.lengthOf(heights, 1, `the panels are ${Array.join(Array.map(heights, String), ', ')} px tall`);
      });
    },
    DEMO_TIMEOUT,
  );
});
