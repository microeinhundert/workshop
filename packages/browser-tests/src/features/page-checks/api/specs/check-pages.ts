import { expect } from '@playwright/test';
import { Array } from 'effect';

import { browserTest } from '#src/features/page-checks/api/specs/browser-test.ts';
import { type CheckedPage, checkedPage } from '#src/features/page-checks/model/checked-page.ts';

/**
 * Declares one test per page, named after it: the page opens without problems (`pageProblems`), axe finds no
 * accessibility problems on it where the run checks them, and its full-page screenshot matches its baseline where the
 * run compares screenshots. A failed check does not stop the others, so one run reports all of them.
 */
export const checkPages = (pages: readonly (CheckedPage | string)[]) => {
  Array.forEach(Array.map(pages, checkedPage), ({ name, path }) => {
    browserTest(name, async ({ accessibilityProblems, page, shouldCompareScreenshots, visit }) => {
      await visit(path);

      expect.soft(await accessibilityProblems(), 'accessibility problems').toEqual([]);

      if (shouldCompareScreenshots) {
        await expect.soft(page).toHaveScreenshot(`${name}.png`, {
          fullPage: true,
        });
      }
    });
  });
};
