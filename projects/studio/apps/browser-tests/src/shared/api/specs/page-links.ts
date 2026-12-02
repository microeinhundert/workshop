import type { Page } from '@playwright/test';

/**
 * The address the first element `selector` matches on the page links to, or the home page when it links nowhere.
 */
export const linkOf = async (page: Page, selector: string) => {
  return (await page.locator(selector).first().getAttribute('href')) ?? '/';
};
