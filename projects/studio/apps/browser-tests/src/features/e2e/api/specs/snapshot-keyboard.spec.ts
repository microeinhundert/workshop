import { expect, type Page, test } from '@playwright/test';

import { filtersButton, filterSelect, filtersTitle, openFiltersWithEnter, searchBox } from '#src/shared/api/specs/snapshot-filters.ts';
import { closeLightboxWithEscape, expectLightboxOn, snapshotTile, tabTo } from '#src/shared/api/specs/snapshot-gallery.ts';
import { routeSnapshotImages } from '#src/shared/api/specs/snapshot-images.ts';

/**
 * Types the search words in the search box of the dialog, which takes the focus as the dialog opens.
 */
const typeSearchWords = async (page: Page) => {
  await expect(searchBox(page)).toBeFocused();

  await page.keyboard.type('Biergarten');

  await expect(page).toHaveURL(/text=Biergarten/u);
};

/**
 * Chooses landscape orientation in the orientation list, reached with Tab, by typing its first letter.
 */
const chooseLandscape = async (page: Page) => {
  await tabTo(page, filterSelect(page, 'Orientation'));
  await page.keyboard.press('L');

  await expect(page).toHaveURL(/orientation=landscape/u);
};

/**
 * Closes the dialog with one press of Escape, which gives the focus back to the button that opened it.
 */
const closeFiltersWithEscape = async (page: Page) => {
  await page.keyboard.press('Escape');

  await expect(filtersTitle(page)).toBeHidden();
  await expect(filtersButton(page)).toBeFocused();
};

test('searches, filters, finds a snapshot in the gallery, opens it and closes it again with the keyboard alone', async ({ page }) => {
  await routeSnapshotImages(page);
  await page.goto('/snapshots');

  await expect(snapshotTile(page, 'Biergarten 1')).toBeVisible();

  await test.step('open the dialog of the search and filters with its button and type the search words', async () => {
    await openFiltersWithEnter(page);
    await typeSearchWords(page);
  });

  await test.step('choose landscape orientation in the orientation list', () => {
    return chooseLandscape(page);
  });

  await test.step('close the dialog with Escape, which gives the focus back to its button', () => {
    return closeFiltersWithEscape(page);
  });

  await test.step('reach the first snapshot of the gallery and open it', async () => {
    await tabTo(page, snapshotTile(page, 'Biergarten 1'));
    await page.keyboard.press('Enter');
    await expectLightboxOn(page, 1);
  });

  await test.step('close the lightbox with one press of Escape, which gives the focus back to the snapshot', async () => {
    await closeLightboxWithEscape(page);

    await expect(snapshotTile(page, 'Biergarten 1')).toBeFocused();
  });
});
