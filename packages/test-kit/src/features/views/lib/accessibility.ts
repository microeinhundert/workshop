import axe from 'axe-core';
import { Array, Effect } from 'effect';

import { axeSelector } from '#src/features/accessibility/lib/axe-problems.ts';

/**
 * The axe rules a check in happy-dom leaves out, each with its reason: happy-dom lays nothing out and resolves no
 * colors, so axe can never measure `color-contrast` there (it only ever reports it as needing review); a primitive is
 * checked on its own, outside the page landmarks that hold it on a page, so `region` would flag every one.
 */
const RULES_WITHOUT_LAYOUT = {
  'color-contrast': {
    enabled: false,
  },
  region: {
    enabled: false,
  },
};

/**
 * One rule a rendered element breaks, read as `<rule>: <selector>`, so a failing assertion names both.
 */
const describeViolations = (violations: readonly axe.Result[]) => {
  return Array.flatMap(violations, (violation) => {
    return Array.map(violation.nodes, (node) => {
      return `${violation.id}: ${axeSelector(node.target)}`;
    });
  });
};

/**
 * Every WCAG and best-practice rule an element and its descendants break, by axe in the test document, as
 * `<rule>: <selector>`; an accessible element breaks none. axe failing to run at all is a defect of the test.
 */
export const accessibilityViolations = Effect.fn('accessibilityViolations')(function* (root: Element) {
  const results = yield* Effect.promise(() => {
    return axe.run(root, {
      rules: RULES_WITHOUT_LAYOUT,
    });
  });

  return describeViolations(results.violations);
});
