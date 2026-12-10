import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';

import { axeTags } from '#src/features/accessibility/lib/axe-problems.ts';

/**
 * What axe checks a page for: WCAG 2.2 AA, with axe's best practices where asked, and the rules a check leaves out.
 */
interface AnalysisOptions {
  readonly bestPractices?: boolean;
  readonly skippedRules?: readonly string[];
}

/**
 * Runs axe on a page as it is, for WCAG 2.2 AA (and the best practices, where `bestPractices` is set) without the
 * `skippedRules`. The promise rejects where axe cannot run; a caller wraps it in the failure of its own.
 */
export const analyzedPage = (page: Page, options: AnalysisOptions = {}) => {
  return new AxeBuilder({
    page,
  })
    .withTags(axeTags(options))
    .disableRules([...(options.skippedRules ?? [])])
    .analyze();
};
