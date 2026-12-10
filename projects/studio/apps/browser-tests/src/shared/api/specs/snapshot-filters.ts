import { expect, type Locator, type Page } from '@playwright/test';

import { hydrated } from '#src/shared/api/specs/hydrated.ts';
import { tabTo } from '#src/shared/api/specs/snapshot-gallery.ts';

/**
 * The button that opens the Snapshot Finder's search and filter dialog, named "Filters" and, while filters narrow the
 * search, "Filters 2 active" with their count.
 */
export const filtersButton = (page: Page) => {
  return page.getByRole('button', {
    name: /^Filters/u,
  });
};

/**
 * The search and filter dialog, the modal dialog named "Search and filters".
 */
export const filtersDialog = (page: Page) => {
  return page.getByRole('dialog', {
    name: 'Search and filters',
  });
};

/**
 * What shows of the dialog while it is open: its title. The dialog element itself takes no room, since its panel is laid
 * over the page, so it is the title that is visible or hidden.
 */
export const filtersTitle = (page: Page) => {
  return filtersDialog(page).getByRole('heading', {
    name: 'Search and filters',
  });
};

/**
 * The search box of the filters, which only exists while the dialog is open.
 */
export const searchBox = (page: Page) => {
  return filtersDialog(page).getByRole('searchbox', {
    name: 'Search',
  });
};

/**
 * A select of the filters by the label that names it, which only exists while the dialog is open.
 */
export const filterSelect = (page: Page, label: string): Locator => {
  return filtersDialog(page).getByRole('combobox', {
    name: label,
  });
};

/**
 * Opens the search and filter dialog with a click on its button, once the page is hydrated.
 */
export const openFilters = async (page: Page) => {
  await hydrated(page);
  await filtersButton(page).click();
  await expect(filtersTitle(page)).toBeVisible();
};

/**
 * Opens the search and filter dialog with the keyboard, once the page is hydrated: the button is reached with Tab and
 * pressed with Enter.
 */
export const openFiltersWithEnter = async (page: Page) => {
  await hydrated(page);
  await tabTo(page, filtersButton(page));
  await page.keyboard.press('Enter');
  await expect(filtersTitle(page)).toBeVisible();
};

/**
 * Closes the dialog with "Show results", the page behind it already showing the results.
 */
export const closeFilters = async (page: Page) => {
  await filtersDialog(page)
    .getByRole('button', {
      name: 'Show results',
    })
    .click();
  await expect(filtersTitle(page)).toBeHidden();
};
