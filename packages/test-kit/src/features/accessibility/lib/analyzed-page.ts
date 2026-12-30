import { AxeBuilder } from '@axe-core/playwright';
import { thrownText } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import type { Page } from 'playwright';

import { AxeCheckFailed } from '#src/features/accessibility/lib/axe-failures.ts';
import { axeTags } from '#src/features/accessibility/lib/axe-problems.ts';

/**
 * What axe checks a page for: WCAG 2.2 AA, with axe's best practices where asked, and the rules a check leaves out.
 */
interface AnalysisOptions {
  readonly bestPractices?: boolean;
  readonly skippedRules?: readonly string[];
}

/**
 * Runs axe on a page as it is, for WCAG 2.2 AA (and the best practices, where `bestPractices` is
 * set) without the `skippedRules`; only the violations name all their elements. The promise rejects
 * where axe cannot run; `checkedPage` is the effect that turns the rejection into `AxeCheckFailed`.
 */
export const analyzedPage = (page: Page, options: AnalysisOptions = {}) => {
  return (
    new AxeBuilder({
      page,
    })
      // Before the tags, which are added to these options. Without it axe also writes a
      // selector for every element that passes, a third of the time of a long page.
      .options({
        resultTypes: ['violations'],
      })
      .withTags(axeTags(options))
      .disableRules([...(options.skippedRules ?? [])])
      .analyze()
  );
};

/**
 * `analyzedPage` as an effect that fails with `AxeCheckFailed`, naming the page, where axe cannot run.
 */
export const checkedPage = (page: Page, url: string, options: AnalysisOptions = {}) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return AxeCheckFailed.make({
        cause,
        message: `${url}: axe could not check the page: ${thrownText(cause)}`,
      });
    },
    try: () => {
      return analyzedPage(page, options);
    },
  });
};
