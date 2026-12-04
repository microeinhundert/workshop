import { Array, Schema } from 'effect';

import { CapturedCheckSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';

/**
 * Everything a capture does not hold to: the screenshots and recorded texts that differ from the baseline and the axe
 * violations, each under the page and width it was found at. None when it holds.
 */
export const verificationProblems = (captured: readonly CapturedPage[]) => {
  const checks = Array.filter(captured, Schema.is(CapturedCheckSchema));

  return Array.flatMap(checks, (check) => {
    return Array.map(check.problems, (problem) => {
      return `${check.name}: ${problem}`;
    });
  });
};
