import type { Page } from '@playwright/test';

import { IMAGE_MARK, observeImages } from '#src/features/capture/api/specs/in-page.ts';
import { pageErrors } from '#src/features/capture/api/specs/page-errors.ts';
import { CAPTURE_VIEWPORT } from '#src/features/capture/model/capture-viewports.ts';

/**
 * Prepares the page for a capture: it loads without the browser's cache, notes its images as they load from its first
 * script on and has the viewport a page is loaded at. Returns the errors the page throws or logs from then on.
 */
export const preparePage = async (page: Page) => {
  const errors = pageErrors(page);
  const session = await page.context().newCDPSession(page);

  await session.send('Network.setCacheDisabled', {
    cacheDisabled: true,
  });
  await page.addInitScript(observeImages, IMAGE_MARK);
  await page.setViewportSize(CAPTURE_VIEWPORT);

  return errors;
};
