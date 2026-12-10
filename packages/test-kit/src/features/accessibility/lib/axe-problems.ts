import type { Result } from 'axe-core';
import { Array, Predicate } from 'effect';

/**
 * The axe rule tags of WCAG 2.2 at level AA: every success criterion of levels A and AA from WCAG 2.0, 2.1 and 2.2.
 */
export const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * What a check of the axe rule tags may add to WCAG 2.2 AA: axe's best practices, which hold the headings to their order
 * (`heading-order`) and the landmarks to one `main`.
 */
interface AxeTagOptions {
  readonly bestPractices?: boolean;
}

/**
 * The axe rule tags a check runs: WCAG 2.2 AA, and axe's best practices where the check asks for them.
 */
export const axeTags = ({ bestPractices = false }: AxeTagOptions) => {
  if (!bestPractices) {
    return WCAG_22_AA;
  }

  return [...WCAG_22_AA, 'best-practice'];
};

/**
 * How one element a violation names is reported: its selector, a chain of selectors across shadow roots and frames.
 */
export const axeSelector = (target: Result['nodes'][number]['target']) => {
  return Array.join(
    Array.map(target, (selector) => {
      return Array.join(Array.ensure(selector), ' >> ');
    }),
    ' | ',
  );
};

/**
 * How each violation axe found is reported: its rule, its impact, what it asks for and the elements that break it, led
 * by where it was found (a page and its colour scheme, say) when the caller says.
 */
export const axeProblems = (violations: readonly Result[], where?: string) => {
  return Array.map(violations, (violation) => {
    const elements = Array.join(
      Array.map(violation.nodes, (node) => {
        return axeSelector(node.target);
      }),
      ', ',
    );

    const problem = `axe ${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help} at ${elements}`;

    if (Predicate.isUndefined(where)) {
      return problem;
    }

    return `${where}: ${problem}`;
  });
};
