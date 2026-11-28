import type { Page } from '@playwright/test';

/**
 * Types a key into the connection page's key field in place of what it held.
 */
export const enterKey = async (page: Page, key: string) => {
  const field = page.locator('#key');

  await field.clear();
  await field.pressSequentially(key);
};
