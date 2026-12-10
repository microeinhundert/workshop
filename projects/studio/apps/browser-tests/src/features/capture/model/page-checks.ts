import { stripVTControlCharacters } from 'node:util';

import { Array, pipe, Predicate, String } from 'effect';

/**
 * The share of a screenshot's pixels that may differ from the baseline before it fails: the font rasterisation and
 * image decoding of two runs of the same page differ in a few edge pixels, far below a changed layout or colour.
 */
export const SCREENSHOT_TOLERANCE = 0.005;

/**
 * How a screenshot that does not match the baseline is reported: the first line of what Playwright's comparison threw,
 * which says how many pixels differ or that the sizes do not, without its terminal colours.
 */
export const screenshotProblem = (thrown: Error | string) => {
  const message = Predicate.isString(thrown) ? thrown : thrown.message;

  const firstLine = pipe(stripVTControlCharacters(message), String.split('\n'), Array.headNonEmpty);

  return `screenshot: ${String.trim(firstLine)}`;
};
