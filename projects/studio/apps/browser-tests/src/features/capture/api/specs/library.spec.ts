import { expect } from '@playwright/test';

import { CAPTURE_OPTIONS, captureTest } from '#src/features/capture/api/specs/capture-test.ts';
import { imageViewer, viewerImages } from '#src/shared/api/specs/image-viewer.ts';
import { linkOf } from '#src/shared/api/specs/page-links.ts';

captureTest.use(CAPTURE_OPTIONS);

/**
 * A completed image of the library, which opens its result.
 */
const READY_IMAGE = 'main a[data-state="ready"]';

captureTest('captures the library of completed and failed images and the page of a result', async ({ capture, page }) => {
  await capture.load('home', '/');
  await capture.load('favorites-empty', '/library?filter=favorites');
  await capture.load('library', '/library');
  await capture.load('result', await linkOf(page, READY_IMAGE));

  await capture.interaction('result-details', async () => {
    await page.locator('button[aria-label="Details"]').click();

    await expect(page.locator('#repeat')).toBeVisible();
  });
});

captureTest('captures the viewer of a failed image, which has no page of its own', async ({ capture, page }) => {
  await capture.load('library', '/library');

  await capture.interaction('viewer-failed', async () => {
    await page.locator('main button[data-state]').first().click();

    await expect(viewerImages(page)).toBeVisible();
    await expect(imageViewer(page).getByText("This image didn't finish")).toBeInViewport();
    await expect(imageViewer(page).locator('#retry')).toBeVisible();
  });
});

captureTest('captures the dialog that asks before the viewer repeats an image', async ({ capture, page }) => {
  await capture.load('library', '/library');

  await page.locator(READY_IMAGE).first().click();
  await imageViewer(page).locator('button[aria-label="Details"]').click();

  await capture.interaction('viewer-repeat-dialog', async () => {
    await imageViewer(page).locator('#repeat').click();

    await expect(page.locator('#repeat-confirm')).toBeVisible();
  });
});

captureTest('captures the viewer of the library, its details, a favorite and the delete dialog', async ({ capture, page }) => {
  const viewer = imageViewer(page);

  await capture.load('library', '/library');

  await capture.interaction('viewer', async () => {
    await page.locator(READY_IMAGE).first().click();

    await expect(viewerImages(page)).toBeVisible();
  });

  await capture.interaction('viewer-details', async () => {
    await viewer.locator('button[aria-label="Details"]').click();

    await expect(
      viewer.getByRole('button', {
        name: 'Close details',
      }),
    ).toBeVisible();
  });

  await capture.interaction('viewer-favorite', async () => {
    await viewer.locator('button[aria-label="Favorite"]').click();

    await expect(viewer.locator('button[aria-pressed="true"]')).toBeVisible();
  });

  await capture.interaction('delete-dialog', async () => {
    await page.locator('button[aria-label="Delete"]').first().click();

    await expect(
      page.locator('#delete-dialog').getByRole('button', {
        name: 'Delete image',
      }),
    ).toBeVisible();
  });

  await capture.load('favorites', '/library?filter=favorites');
});
