import { expect, type Page } from '@playwright/test';

import { hydrated } from '#src/shared/api/specs/hydrated.ts';

/**
 * The orange warning button in the Snapshot Finder's header, named "Search notices" with how many there are.
 */
export const noticesButton = (page: Page) => {
  return page.getByRole('button', {
    name: /^Search notices \(\d+\)$/u,
  });
};

/**
 * The search notices dialog, the modal dialog named "About this search".
 */
export const noticesDialog = (page: Page) => {
  return page.getByRole('dialog', {
    name: 'About this search',
  });
};

/**
 * What shows of the dialog while it is open: its title, since the dialog element itself takes no room.
 */
export const noticesTitle = (page: Page) => {
  return noticesDialog(page).getByRole('heading', {
    name: 'About this search',
  });
};

/**
 * Opens the search notices dialog with a click on its button, once the page is hydrated.
 */
export const openNotices = async (page: Page) => {
  await hydrated(page);
  await noticesButton(page).click();
  await expect(noticesTitle(page)).toBeVisible();
};

/**
 * Closes the search notices dialog with Escape, which gives focus back to its button.
 */
export const closeNotices = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(noticesTitle(page)).toBeHidden();
  await expect(noticesButton(page)).toBeFocused();
};
