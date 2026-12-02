import { assert, layer } from '@effect/vitest';
import { scopedBrowser, scopedPage } from '@microeinhundert/docs/tests/helpers/accessibility.ts';
import { DESKTOP_WIDTH, measured, PHONE_WIDTH, scopedWidthContext } from '@microeinhundert/docs/tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '@microeinhundert/docs/tests/helpers/served-site.ts';
import { Array, Duration, Effect, pipe, Result, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Browser, BrowserContext } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

import { measureMarkerInsets, measureStepLeading } from '#tests/helpers/in-page-hook-flow.ts';

/**
 * How long a check of the diagram of a hook call may take: launching Chromium and loading the page once or twice, a few
 * seconds on a quiet machine but more than Vitest's 5 s default on a busy one.
 */
const DIAGRAM_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The page with the diagram of a hook call, the site's numbered timeline in a card.
 */
const HOOK_FLOW_PAGE = 'docs/getting-started/how-a-hook-call-is-decided';

/**
 * The padding of the site's cards, in CSS pixels: fumadocs' `Card` and the "At a glance" card both take `p-4`.
 */
const CARD_PADDING = 16;

/**
 * How far a measured position may fall short of what it should be, in CSS pixels: layout rounds to fractions of one.
 */
const SUBPIXEL = 0.5;

/**
 * Where the step markers of the diagram of a hook call sit in its card, on the page at the URL in the context.
 */
const markerInsets = Effect.fn('markerInsets')(function* (context: BrowserContext, url: string) {
  const page = yield* scopedPage(context, url);

  return yield* measured({
    awaited: "the diagram's step markers",
    measure: measureMarkerInsets,
    page,
    url,
  });
}, Effect.scoped);

/**
 * The space between the wrapped lines of each step's title and detail in the diagram of a hook call, on the page at the
 * URL in the context.
 */
const stepLeading = Effect.fn('stepLeading')(function* (context: BrowserContext, url: string) {
  const page = yield* scopedPage(context, url);

  return yield* measured({
    awaited: "the leading of the diagram's steps",
    measure: measureStepLeading,
    page,
    url,
  });
}, Effect.scoped);

/**
 * What is wrong with the padding of the card of a hook call at a viewport width: any other than the site's cards'.
 */
const paddingProblems = (width: number, padding: number): readonly string[] => {
  if (Math.abs(padding - CARD_PADDING) <= SUBPIXEL) {
    return [];
  }

  return [`at ${width} px, the card's padding is ${padding} px, not the ${CARD_PADDING} px of the site's cards`];
};

/**
 * What is wrong with the diagram of a hook call at a viewport width: a padding other than the site's cards', or a step
 * marker closer to the card's border than that padding.
 */
const markerProblems = Effect.fn('markerProblems')(function* (browser: Browser, url: string, width: number) {
  const context = yield* scopedWidthContext(browser, width);
  const insets = yield* markerInsets(context, url);

  assert.lengthOf(insets.markers, 4, `the diagram at ${width} px has its four step markers`);

  const markers = Array.filterMap(insets.markers, (left, index) => {
    if (left + SUBPIXEL >= CARD_PADDING) {
      return Result.failVoid;
    }

    return Result.succeed(`at ${width} px, step ${index + 1}'s marker is ${left.toFixed(1)} px from the card's border, inside its ${CARD_PADDING} px padding`);
  });

  return [...paddingProblems(width, insets.padding), ...markers];
}, Effect.scoped);

// The live clock, so that the caps of the measurements in the page (`withinTime`) run out.
layer(builtSiteLayer, {
  excludeTestServices: true,
})('The built site on a phone', (it) => {
  it.effect(
    "keeps the step markers of the diagram of a hook call clear of its card's border by the site's card padding, on a phone and on a desktop",
    () => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;

        const url = yield* HttpServer.addressFormattedWith((origin) => {
          return Effect.succeed(pipe(origin, String.concat(SITE_BASE), String.concat(HOOK_FLOW_PAGE)));
        });

        const problems = yield* Effect.forEach(
          [PHONE_WIDTH, DESKTOP_WIDTH],
          (width) => {
            return markerProblems(browser, url, width);
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    DIAGRAM_TIMEOUT,
  );

  it.effect(
    "spaces a wrapped step title of the diagram of a hook call no wider than the step's text, as the site's headings are",
    () => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;
        const context = yield* scopedWidthContext(browser, PHONE_WIDTH);

        const url = yield* HttpServer.addressFormattedWith((origin) => {
          return Effect.succeed(pipe(origin, String.concat(SITE_BASE), String.concat(HOOK_FLOW_PAGE)));
        });

        const steps = yield* stepLeading(context, url);

        assert.lengthOf(steps, 4);

        assert.deepStrictEqual(
          Array.filter(steps, (step) => {
            return step.title > step.detail + SUBPIXEL;
          }),
          [],
        );
      });
    },
    DIAGRAM_TIMEOUT,
  );
});
