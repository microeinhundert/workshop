import type { Result } from 'axe-core';
import { Array, Option, pipe, Predicate, String } from 'effect';

import { withoutTerminalColors } from '#src/browser/spec-outcome.ts';

/**
 * The axe rule tags of WCAG 2.2 at level AA: every success criterion of levels A and AA from WCAG 2.0, 2.1 and 2.2.
 */
export const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * The share of a screenshot's pixels that may differ from the baseline before it fails: the font rasterisation and
 * image decoding of two runs of the same page differ in a few edge pixels, far below a changed layout or colour.
 */
export const SCREENSHOT_TOLERANCE = 0.005;

/**
 * How one element a violation names is reported: its selector, a chain of selectors across shadow roots and frames.
 */
const selectorOf = (target: Result['nodes'][number]['target']) => {
  return Array.join(
    Array.map(target, (selector) => {
      return Array.join(Array.ensure(selector), ' >> ');
    }),
    ' | ',
  );
};

/**
 * How each violation axe found is reported: its rule, its impact, what it asks for and the elements that break it.
 */
export const axeProblems = (violations: readonly Result[]) => {
  return Array.map(violations, (violation) => {
    const elements = Array.join(
      Array.map(violation.nodes, (node) => {
        return selectorOf(node.target);
      }),
      ', ',
    );

    return `axe ${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help} at ${elements}`;
  });
};

/**
 * How a screenshot that does not match the baseline is reported: the first line of what Playwright's comparison threw,
 * which says how many pixels differ or that the sizes do not, without its terminal colours.
 */
export const screenshotProblem = (thrown: Error | string) => {
  const message = Predicate.isString(thrown) ? thrown : thrown.message;

  const firstLine = pipe(
    withoutTerminalColors(message),
    String.split('\n'),
    Array.head,
    Option.getOrElse(() => {
      return message;
    }),
  );

  return `screenshot: ${String.trim(firstLine)}`;
};
