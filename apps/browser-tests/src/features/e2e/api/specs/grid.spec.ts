import { expect, type Locator, type Page, test } from '@playwright/test';

import { viewerImages } from '#src/shared/api/specs/image-viewer.ts';

/**
 * A completed image of the library, which opens the viewer.
 */
const READY_IMAGE = 'main a[data-state="ready"]';

/**
 * The size of the window the library is first drawn in: wide, so the images lie in few rows.
 */
const WIDE_WINDOW = {
  height: 400,
  width: 1600,
};

/**
 * The size of a phone's window: narrow, so the same images lie in many more rows, far below where they were.
 */
const NARROW_WINDOW = {
  height: 400,
  width: 390,
};

/**
 * How far the wheel scrolls the library, in pixels: further than it is long.
 */
const SCROLL_DISTANCE = 100_000;

/**
 * How long a click on an image gets to open the viewer before the library is loaded again and the image clicked
 * again, in milliseconds.
 */
const OPEN_TIME = 3000;

/**
 * Opens the viewer from the tile `tile` of the library, once its page has loaded. A click that lands before the page is
 * hydrated follows the image's link to its result page instead, so the library is loaded and the tile clicked again until
 * the viewer opens.
 */
const openViewerFrom = async (page: Page, tile: (page: Page) => Locator) => {
  await expect(async () => {
    await page.goto('/library');
    await page.waitForLoadState('load');
    await tile(page).click();
    await expect(viewerImages(page)).toBeVisible({
      timeout: OPEN_TIME,
    });
  }).toPass();
};

/**
 * The first completed image of the library page.
 */
const firstImage = (page: Page) => {
  return page.locator(READY_IMAGE).first();
};

/**
 * The last completed image of the library page.
 */
const lastImage = (page: Page) => {
  return page.locator(READY_IMAGE).last();
};

test('gives focus back to the tile that opened the viewer after a resize moved it far from the window', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);
  await page.goto('/library');

  const href = await lastImage(page).getAttribute('href');

  await openViewerFrom(page, lastImage);
  await page.setViewportSize(NARROW_WINDOW);
  await expect(viewerImages(page)).toBeVisible();
  await page.locator('#viewer-close').click();
  await expect(viewerImages(page)).toBeHidden();

  await expect(page.locator(':focus')).toHaveAttribute('href', href ?? '');
});

/**
 * Favorites the first image of the library from the viewer and closes the viewer.
 */
const favoriteFirstImage = async (page: Page) => {
  await openViewerFrom(page, firstImage);
  await page.locator('button[aria-label="Add to favorites"]').click();
  await expect(page.locator('button[aria-pressed="true"]')).toBeVisible();
  await page.locator('#viewer-close').click();
  await expect(viewerImages(page)).toBeHidden();
};

/**
 * Loads the library in the narrow window and scrolls it to its last image.
 */
const scrollLibraryDown = async (page: Page) => {
  await page.setViewportSize(NARROW_WINDOW);
  await page.goto('/library');
  await expect(lastImage(page)).toBeAttached();
  await page.mouse.move(NARROW_WINDOW.width / 2, NARROW_WINDOW.height / 2);
  await page.mouse.wheel(0, SCROLL_DISTANCE);
  await expect(lastImage(page)).toBeInViewport();
};

test('lists the favorites from their top after the whole library was scrolled down', async ({ page }) => {
  await page.goto('/library');
  await favoriteFirstImage(page);
  await scrollLibraryDown(page);

  await page
    .getByRole('link', {
      name: 'Favorites',
    })
    .click();

  await expect(page.locator(READY_IMAGE)).toHaveCount(1);
  await expect(firstImage(page)).toBeInViewport();
});
