import type { Locator, Page } from '@playwright/test';

/**
 * How far the page is scrolled down, in pixels, read in the page.
 */
export const scrollOffset = (page: Page) => {
  return page.evaluate(() => {
    return window.scrollY;
  });
};

/**
 * Gives the focus to a control, which the browser scrolls into view as it does for a person who tabs to it.
 */
export const focusOn = async (control: Locator) => {
  await control.focus();
};
