import { scopedContext, scopedPage, withinTime } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, Function, Number, Option, Order, pipe } from 'effect';
import type { Browser, BrowserContext, Page } from 'playwright';

import { measureCutOff, measurePageWidth, measureWideElements, type WideElement } from '#tests/helpers/in-page-fit.ts';
import { measureSplitLandingNames, measureSplitTableWords } from '#tests/helpers/in-page-line-breaks.ts';

/**
 * The width of a phone the site is read on, in CSS pixels: an iPhone's, between
 * the 360 px of a small Android phone and the 430 px of a large iPhone.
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
 * The widths a table is read at: those of the phones, a laptop's, and an upright
 * tablet's, where the sidebar leaves the page less room than a wide phone has.
 */
export const TABLE_WIDTHS = [
  ...PHONE_WIDTHS,
  {
    width: 768,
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
 * How long one measurement in a page may take, a `page.evaluate` that takes no timeout
 * of its own: walking every element of the longest page takes well under a second.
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
 * A measurement in a page: the page and its URL, what it measures, and the
 * function of an `in-page-*.ts` module that measures it inside the page.
 */
export interface Measurement<Value> {
  readonly awaited: string;
  readonly measure: () => Value;
  readonly page: Page;
  readonly url: string;
}

/**
 * What a measurement in a page finds, failing with the page and
 * what it measured when it does not answer within its time.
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
 * What is wrong with the code of the landing page at the URL in
 * the context: a name that breaks although a line holds it whole.
 */
export const landingCodeProblems = Effect.fn('landingCodeProblems')(function* (context: BrowserContext, url: string) {
  const page = yield* scopedPage(context, url);

  return yield* measured({
    awaited: 'the names split in the code of the landing page',
    measure: measureSplitLandingNames,
    page,
    url,
  });
}, Effect.scoped);

/**
 * What is wrong with the tables of the page at the URL in the context, named by its path: one that is cut at the edge
 * of its box, as the command of the landing page may be too, and code in one that breaks inside a word.
 */
export const tableProblems = Effect.fn('tableProblems')(function* (context: BrowserContext, url: string, path: string) {
  const page = yield* scopedPage(context, url);

  const cut = yield* measured({
    awaited: 'what the page cuts off',
    measure: measureCutOff,
    page,
    url,
  });

  const split = yield* measured({
    awaited: 'the words split in the code of its tables',
    measure: measureSplitTableWords,
    page,
    url,
  });

  const splitTexts = Array.map(split, (code) => {
    return `${code} breaks inside a word`;
  });

  return Array.map(Array.appendAll(cut, splitTexts), (problem) => {
    return `/${path}: ${problem}`;
  });
}, Effect.scoped);
