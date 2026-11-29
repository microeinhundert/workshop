import type { Page } from '@playwright/test';

import { IMAGE_MARK, OBSERVED_MARK_PREFIX, observeImages, observePage } from '#src/features/capture/api/specs/in-page.ts';
import { pageErrors } from '#src/features/capture/api/specs/page-errors.ts';
import { MEASURE_VIEWPORT } from '#src/features/capture/model/capture-viewports.ts';

/**
 * The entry types `observePage` records: Largest Contentful Paint candidates, layout shifts, paints and long tasks.
 */
const OBSERVED_TYPES = ['largest-contentful-paint', 'layout-shift', 'paint', 'longtask'];

/**
 * Shortest event `observePage` records, the least the Event Timing API reports.
 */
const SHORTEST_EVENT = 16;

/**
 * The arguments of `observePage`: its marks are named `prefix`.
 */
export const observePageArguments = (prefix: string) => {
  return {
    prefix,
    shortestEvent: SHORTEST_EVENT,
    types: OBSERVED_TYPES,
  };
};

/**
 * Prepares the page for a capture: it loads without the browser's cache, observes its own performance from its first
 * script on and has the viewport it is measured at. Returns the errors the page throws or logs from then on.
 */
export const preparePage = async (page: Page) => {
  const errors = pageErrors(page);
  const session = await page.context().newCDPSession(page);

  await session.send('Network.setCacheDisabled', {
    cacheDisabled: true,
  });
  await page.addInitScript(observePage, observePageArguments(OBSERVED_MARK_PREFIX));
  await page.addInitScript(observeImages, IMAGE_MARK);
  await page.setViewportSize(MEASURE_VIEWPORT);

  return errors;
};
