import { expect, type Page } from '@playwright/test';

import { CAPTURE_OPTIONS, captureTest } from '#src/features/capture/api/specs/capture-test.ts';
import { closeFilters, filtersDialog, filterSelect, openFilters, searchBox } from '#src/shared/api/specs/snapshot-filters.ts';
import { expectLightboxDetails, lightboxControl, snapshotTile } from '#src/shared/api/specs/snapshot-gallery.ts';
import { routeSnapshotImages } from '#src/shared/api/specs/snapshot-images.ts';
import { closeNotices, openNotices } from '#src/shared/api/specs/snapshot-notices.ts';

captureTest.use(CAPTURE_OPTIONS);

/**
 * The choice of the orientation list that narrows the gallery to wide photographs.
 */
const landscapeChoice = (page: Page) => {
  return page.getByRole('option', {
    name: 'Landscape',
  });
};

/**
 * Types the search words in the opened dialog.
 */
const typeSearchWords = async (page: Page) => {
  await searchBox(page).pressSequentially('Biergarten');

  await expect(page).toHaveURL(/text=Biergarten/u);
};

/**
 * Chooses the "Events" scene chip of the opened dialog, which then shows as chosen.
 */
const chooseEventsScene = async (page: Page) => {
  await filtersDialog(page)
    .getByRole('radio', {
      name: 'Events',
    })
    .click();

  await expect(page).toHaveURL(/scene=events/u);
};

/**
 * Opens the orientation list in the dialog, which shows its choices in a glass popup.
 */
const openOrientationList = async (page: Page) => {
  await filterSelect(page, 'Orientation').click();

  await expect(landscapeChoice(page)).toBeVisible();
};

/**
 * Chooses landscape in the opened list and closes the dialog on the results.
 */
const chooseLandscape = async (page: Page) => {
  await landscapeChoice(page).click();
  await closeFilters(page);

  await expect(snapshotTile(page, 'Biergarten 1')).toBeVisible();
};

captureTest('captures the Snapshot Finder’s gallery, its search notices dialog, its filter dialog, a snapshot in its lightbox with its details, and a favorite', async ({ capture, page }) => {
  await routeSnapshotImages(page);
  await capture.load('snapshots', '/snapshots');

  await capture.interaction('snapshot-notices', async () => {
    await openNotices(page);
  });
  await closeNotices(page);

  await capture.interaction('snapshot-filters', async () => {
    await openFilters(page);
    await typeSearchWords(page);
    await chooseEventsScene(page);
  });
  await capture.interaction('snapshot-filters-select', () => {
    return openOrientationList(page);
  });
  await capture.interaction('snapshot-filtered', () => {
    return chooseLandscape(page);
  });

  await capture.interaction('snapshot-lightbox', async () => {
    await snapshotTile(page, 'Biergarten 1').click();
    await expectLightboxDetails(page, 'Biergarten 1');
  });

  await capture.interaction('snapshot-favorited', async () => {
    await lightboxControl(page, 'Close snapshot').click();
    await snapshotTile(page, 'Biergarten 2').press('f');

    await expect(snapshotTile(page, 'Biergarten 2')).toBeVisible();
  });

  await capture.load('snapshot-favorites', '/snapshots/favorites');
});
