import { expect, type Page } from '@playwright/test';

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
 * How long the presses on the button get to open the dialog, in milliseconds: a press that lands before the page is
 * hydrated does nothing, so it is made again until the dialog shows.
 */
const OPEN_TIME = 15_000;

/**
 * How long the dialog gets to show after one press, in milliseconds.
 */
const SHOW_TIME = 1000;

/**
 * Opens the search notices dialog with a click on its button, pressing again until it shows.
 */
export const openNotices = async (page: Page) => {
  await expect(async () => {
    await noticesButton(page).click();
    await expect(noticesTitle(page)).toBeVisible({
      timeout: SHOW_TIME,
    });
  }).toPass({
    timeout: OPEN_TIME,
  });
};

/**
 * Closes the search notices dialog with Escape, which gives focus back to its button.
 */
export const closeNotices = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(noticesTitle(page)).toBeHidden();
  await expect(noticesButton(page)).toBeFocused();
};
