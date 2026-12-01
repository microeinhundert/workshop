import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, Number, Option, Order, pipe, Result, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Browser, BrowserContext, Page } from 'playwright';

import { SITE_BASE } from '#src/shared/model/docs-site.ts';
import { scopedBrowser, scopedContext, scopedPage } from '#tests/helpers/accessibility.ts';
import { builtPagePaths } from '#tests/helpers/built-site.ts';
import { measureMarkerInsets, measurePageWidth, measureStepLeading, measureWideElements, type WideElement } from '#tests/helpers/in-page.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';
import { withinTime } from '#tests/helpers/settled-in-time.ts';

/**
 * The width of a phone the site is read on, in CSS pixels: an iPhone's, between the 360 px of a small Android phone and
 * the 430 px of a large iPhone.
 */
const PHONE_WIDTH = 375;

/**
 * The widths every page must fit, in CSS pixels: the narrowest phone still sold (320 px, an iPhone SE of the first
 * generation, or a larger phone with its text zoomed), and the common one.
 */
const PHONE_WIDTHS = [
  {
    width: 320,
  },
  {
    width: PHONE_WIDTH,
  },
];

/**
 * The width of a laptop's browser window, in CSS pixels.
 */
const DESKTOP_WIDTH = 1280;

/**
 * How long loading every page at phone width may take: some 60 pages, four at a time.
 */
const PAGES_TIMEOUT = Duration.toMillis(Duration.minutes(5));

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
 * The elements reaching past the right edge, from the one reaching least far; the sort keeps the order of the document
 * among those reaching as far, so the last is the innermost of the widest.
 */
const BY_REACH = Order.mapInput(Number.Order, (element: WideElement) => {
  return element.right;
});

/**
 * How long one measurement in a page may take, a `page.evaluate` that takes no timeout of its own: walking every element
 * of the longest page takes well under a second.
 */
const MEASURE_TIMEOUT = Duration.seconds(5);

/**
 * A browser context of the given viewport width, for the scope.
 */
const scopedWidthContext = (browser: Browser, width: number) => {
  return scopedContext(browser, {
    viewport: {
      height: 800,
      width,
    },
  });
};

/**
 * A measurement in a page: the page and its URL, what it measures, and the function of `tests/helpers/in-page.ts` that
 * measures it inside the page.
 */
interface Measurement<Value> {
  readonly awaited: string;
  readonly measure: () => Value;
  readonly page: Page;
  readonly url: string;
}

/**
 * What a measurement in a page finds, failing with the page and what it measured when it does not answer within its
 * time.
 */
const measured = <Value>(measurement: Measurement<Value>) => {
  return Effect.promise(() => {
    return measurement.page.evaluate(measurement.measure);
  }).pipe(
    withinTime({
      awaited: measurement.awaited,
      page: measurement.url,
      timeout: MEASURE_TIMEOUT,
    }),
  );
};

/**
 * What names the widest element of a page: its description and how far it reaches.
 */
const widestText = (wide: readonly WideElement[]) => {
  return pipe(
    Array.last(Array.sort(wide, BY_REACH)),
    Option.match({
      onNone: Function.constant('no element reaches past its edge'),
      onSome: (element) => {
        return `the widest element, ${element.description}, reaches ${element.right} px`;
      },
    }),
  );
};

/**
 * What is wrong with the page at the URL in the context: it lays out wider than the viewport, which scrolls or clips it
 * sideways; named by its path and the widest element that makes it so.
 */
const widthProblems = Effect.fn('widthProblems')(function* (context: BrowserContext, url: string, path: string) {
  const page = yield* scopedPage(context, url);

  const width = yield* measured({
    awaited: 'the width of the page',
    measure: measurePageWidth,
    page,
    url,
  });

  if (width.scrollWidth <= width.viewportWidth) {
    return [];
  }

  const wide = yield* measured({
    awaited: 'the elements wider than the viewport',
    measure: measureWideElements,
    page,
    url,
  });

  return [`/${path}: ${width.scrollWidth} px wide at a ${width.viewportWidth} px viewport; ${widestText(wide)}`];
}, Effect.scoped);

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
  it.effect.each(PHONE_WIDTHS)(
    'fits every page into a $width px viewport, with nothing wider than the screen',
    ({ width }) => {
      return Effect.gen(function* () {
        const paths = yield* builtPagePaths;
        const browser = yield* scopedBrowser;
        const context = yield* scopedWidthContext(browser, width);
        const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

        const problems = yield* Effect.forEach(
          paths,
          (path) => {
            return widthProblems(context, pipe(origin, String.concat(SITE_BASE), String.concat(path)), path);
          },
          {
            concurrency: 4,
          },
        );

        assert.isAbove(paths.length, 40);
        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    PAGES_TIMEOUT,
  );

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
