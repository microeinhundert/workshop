import { HYDRATED_ATTRIBUTE } from '@microeinhundert/studio-site/src/app/ui/hydration-mark.ts';
import { expect, type Page } from '@playwright/test';

/**
 * How long the Site's client gets to hydrate a page on a loaded machine, in milliseconds.
 */
const HYDRATED_TIME = 15_000;

/**
 * Waits until the page's client has hydrated, which the Site marks on the document element: a press on a
 * server-rendered control before that does nothing. A spec that presses a control of a page waits with this once after
 * each load of the page, and presses once.
 */
export const hydrated = async (page: Page) => {
  await expect(page.locator('html')).toHaveAttribute(HYDRATED_ATTRIBUTE, 'true', {
    timeout: HYDRATED_TIME,
  });
};
