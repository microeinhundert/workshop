import { expect, type Page, test } from '@playwright/test';

import { closeLightboxWithEscape, expectLightboxOn, snapshotTile, tabTo } from '#src/shared/api/specs/snapshot-gallery.ts';
import { routeSnapshotImages } from '#src/shared/api/specs/snapshot-images.ts';

/**
 * Types the search words in the search box, reached with Tab.
 */
const typeSearchWords = async (page: Page) => {
  await tabTo(
    page,
    page.getByRole('searchbox', {
      name: 'Search',
    }),
  );
  await page.keyboard.type('Biergarten');
};

/**
 * Chooses landscape orientation in the orientation list, reached with Tab, by typing its first letter.
 */
const chooseLandscape = async (page: Page) => {
  await tabTo(
    page,
    page.getByRole('combobox', {
      name: 'Orientation',
    }),
  );
  await page.keyboard.press('L');
  await expect(page).toHaveURL(/orientation=landscape/u);
};

test('searches, filters, finds a snapshot in the gallery, opens it and closes it again with the keyboard alone', async ({ page }) => {
  await routeSnapshotImages(page);
  await page.goto('/snapshots');
  await expect(snapshotTile(page, 'Biergarten 1')).toBeVisible();

  await test.step('type the search words in the search box', () => {
    return typeSearchWords(page);
  });
  await test.step('choose landscape orientation in the orientation list', () => {
    return chooseLandscape(page);
  });
  await test.step('reach the first snapshot of the gallery and open it', async () => {
    await tabTo(page, snapshotTile(page, 'Biergarten 1'));
    await page.keyboard.press('Enter');
    await expectLightboxOn(page, 1);
  });
  await test.step('close the lightbox, which gives the focus back to the snapshot', async () => {
    await closeLightboxWithEscape(page);
    await expect(snapshotTile(page, 'Biergarten 1')).toBeFocused();
  });
});
