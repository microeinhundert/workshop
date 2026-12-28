import { scopedContext, scopedPage, withinTime } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, Function, Number, Option, Order, pipe } from 'effect';
import type { Browser, BrowserContext, Page } from 'playwright';

import { measureCutOff, measurePageWidth, measureSplitWords, measureWideElements, type WideElement } from '#tests/helpers/in-page.ts';

/**
 * The width of a phone the site is read on, in CSS pixels: an iPhone's, between the 360 px of a small Android phone and
 * the 430 px of a large iPhone.
 */
export const PHONE_WIDTH = 375;

/**
 * The widths every page must fit, in CSS pixels: the narrowest phone still sold (320 px, an iPhone SE of the first
 * generation, or a larger phone with its text zoomed), and the common one.
 */
export const PHONE_WIDTHS = [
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
export const DESKTOP_WIDTH = 1280;

/**
 * The widths a page is read at: a phone's, where a table's rows stand as records, and a laptop's.
 */
export const READING_WIDTHS = [
  {
    width: PHONE_WIDTH,
  },
  {
    width: DESKTOP_WIDTH,
  },
];

/**
 * The elements reaching past the right edge, from the one reaching least far; the sort keeps the order of the document
 * among those reaching as far, so the last is the innermost of the widest.
 */
const BY_REACH = Order.mapInput(Number.Order, (element: WideElement) => {
  return element.right;
});

/**
 * How long one measurement in a page may take, a `page.evaluate` that takes no timeout of its own: walking every
 * element of the longest page takes well under a second.
 */
export const MEASURE_TIMEOUT = Duration.seconds(5);

/**
 * A browser context of the given viewport width, for the scope.
 */
export const scopedWidthContext = (browser: Browser, width: number) => {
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
export interface Measurement<Value> {
  readonly awaited: string;
  readonly measure: () => Value;
  readonly page: Page;
  readonly url: string;
}

/**
 * What a measurement in a page finds, failing with the page and what it measured when it does not answer within its
 * time.
 */
export const measured = <Value>(measurement: Measurement<Value>) => {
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
export const widthProblems = Effect.fn('widthProblems')(function* (context: BrowserContext, url: string, path: string) {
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
 * The words of the landing page's code, at the URL in the context, that break although a line holds them whole.
 */
export const splitWordProblems = Effect.fn('splitWordProblems')(function* (context: BrowserContext, url: string) {
  const page = yield* scopedPage(context, url);

  return yield* measured({
    awaited: 'the words the page splits',
    measure: measureSplitWords,
    page,
    url,
  });
}, Effect.scoped);

/**
 * The tables, and the command of the landing page, that the page at the URL in the context cuts at the edge of their
 * box, named by its path.
 */
export const cutOffProblems = Effect.fn('cutOffProblems')(function* (context: BrowserContext, url: string, path: string) {
  const page = yield* scopedPage(context, url);

  const cut = yield* measured({
    awaited: 'what the page cuts off',
    measure: measureCutOff,
    page,
    url,
  });

  return Array.map(cut, (problem) => {
    return `/${path}: ${problem}`;
  });
}, Effect.scoped);
