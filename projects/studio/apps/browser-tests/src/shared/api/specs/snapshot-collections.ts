import { expect, type Page } from '@playwright/test';
import { RegExp } from 'effect';

/**
 * Makes a collection of the name on the collections page and opens its page from the list.
 */
export const makeCollection = async (page: Page, name: string) => {
  await page.locator('input[name="name"]').pressSequentially(name);
  await page
    .getByRole('button', {
      name: 'Make collection',
    })
    .click();
  await page
    .getByRole('link', {
      name: new RegExp.RegExp(RegExp.escape(name), 'u'),
    })
    .click();
  await expect(
    page.getByRole('heading', {
      name,
    }),
  ).toBeVisible();
};

/**
 * Asks to delete the collection the page shows, which opens the dialog that confirms it.
 */
export const askToDeleteCollection = async (page: Page) => {
  await page
    .getByRole('button', {
      name: 'Delete collection',
    })
    .click();
  await expect(
    page.locator('#delete-collection-dialog').getByRole('button', {
      name: 'Delete collection',
    }),
  ).toBeVisible();
};
