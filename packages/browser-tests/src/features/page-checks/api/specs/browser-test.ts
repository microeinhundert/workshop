import { analyzedPage, axeProblems } from '@microeinhundert/test-kit/browsers';
import { expect, type Response, test } from '@playwright/test';
import { Array, Function, MutableRef, Option } from 'effect';

import { settlePage } from '#src/features/page-checks/api/specs/in-page.ts';
import { consoleProblem, errorProblem, reportedProblems, requestProblem, responseProblem } from '#src/features/page-checks/model/page-problems.ts';
import type { BrowserTestOptions } from '#src/features/page-checks/model/test-options.ts';

/**
 * What every browser test can ask for beside Playwright's own fixtures.
 */
interface BrowserTestFixtures {
  /**
   * The problems axe finds on the page as it is, with the accessibility
   * options of the run; none where the run checks no accessibility.
   */
  readonly accessibilityProblems: () => Promise<readonly string[]>;
  /**
   * Runs for every test without being asked for: fails the test on an error the page threw, an error it logged, a
   * request that failed and a 4xx or 5xx response, except the ignored ones.
   */
  readonly pageProblems: undefined;
  /**
   * Opens a path of the tested URL and waits until its fonts and images have settled.
   */
  readonly visit: (path: string) => Promise<null | Response>;
}

/**
 * Playwright's `test`, with the options and fixtures of browser tests.
 */
export const browserTest = test.extend<BrowserTestFixtures & BrowserTestOptions>({
  accessibility: [
    {},
    {
      option: true,
    },
  ],
  accessibilityProblems: async ({ accessibility, page }, use) => {
    await use(async () => {
      if (accessibility === false) {
        return [];
      }

      const results = await analyzedPage(page, accessibility);

      return axeProblems(results.violations, page.url());
    });
  },
  ignoredProblems: [
    [],
    {
      option: true,
    },
  ],
  pageProblems: [
    async ({ ignoredProblems, page }, use) => {
      const problems = MutableRef.make(Array.empty<string>());

      /**
       * Keeps a problem the page reported, where it is one.
       */
      const report = (problem: Option.Option<string>) => {
        Option.match(problem, {
          onNone: Function.constVoid,
          onSome: (found) => {
            MutableRef.update(problems, Array.append(found));
          },
        });
      };

      page.on('pageerror', (error) => {
        report(Option.some(errorProblem(error.message)));
      });

      page.on('console', (message) => {
        report(consoleProblem(message.type(), message.text()));
      });

      page.on('requestfailed', (request) => {
        report(requestProblem(request.failure()?.errorText ?? 'unknown failure', request.method(), request.url()));
      });

      page.on('response', (response) => {
        report(responseProblem(response.status(), response.request().method(), response.url()));
      });

      await use(undefined);

      expect(reportedProblems(MutableRef.get(problems), ignoredProblems), 'problems the page reported').toEqual([]);
    },
    {
      auto: true,
    },
  ],
  shouldCompareScreenshots: [
    false,
    {
      option: true,
    },
  ],
  visit: async ({ page }, use) => {
    await use(async (path) => {
      const response = await page.goto(path);

      await page.evaluate(settlePage);

      return response;
    });
  },
});
