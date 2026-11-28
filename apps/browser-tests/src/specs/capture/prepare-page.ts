import type { Page } from '@playwright/test';

import { MEASURE_VIEWPORT } from '#src/capture/capture-viewports.ts';
import { IMAGE_MARK, OBSERVED_MARK_PREFIX, observeImages, observePage, observePageArguments } from '#src/specs/capture/in-page.ts';

/**
 * Prepares the page for a capture: it loads without the browser's cache, observes its own performance from its first
 * script on and has the viewport it is measured at.
 */
export const preparePage = async (page: Page) => {
  const session = await page.context().newCDPSession(page);

  await session.send('Network.setCacheDisabled', {
    cacheDisabled: true,
  });
  await page.addInitScript(observePage, observePageArguments(OBSERVED_MARK_PREFIX));
  await page.addInitScript(observeImages, IMAGE_MARK);
  await page.setViewportSize(MEASURE_VIEWPORT);
};
