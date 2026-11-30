import { expect, type Locator, type Page } from '@playwright/test';

import { imageViewer, viewerImages } from '#src/shared/api/specs/image-viewer.ts';

/**
 * A completed image of the library, which opens the viewer.
 */
const READY_IMAGE = 'main a[data-state="ready"]';

/**
 * The size of the window the library is first drawn in: wide, so the images lie in few rows.
 */
export const WIDE_WINDOW = {
  height: 400,
  width: 1600,
};

/**
 * The size of a phone's window: narrow, so the same images lie in many more rows, far below where they were.
 */
export const NARROW_WINDOW = {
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
 * The first completed image of the library page.
 */
export const firstImage = (page: Page) => {
  return page.locator(READY_IMAGE).first();
};

/**
 * The last completed image of the library page.
 */
export const lastImage = (page: Page) => {
  return page.locator(READY_IMAGE).last();
};

/**
 * Opens the viewer from the tile `tile` of the library, once its page has loaded, and returns the `href` of the tile
 * that opened it, which it clicks by that `href`: the tile `tile` names can be another one by the time it is clicked, as
 * the grid draws more tiles. A click that lands before the page is hydrated follows the image's link to its result page
 * instead, so the library is loaded and the tile clicked again until the viewer opens. The page shows no sign of being
 * hydrated to wait for instead.
 */
export const openViewerFrom = async (page: Page, tile: (page: Page) => Locator) => {
  let opener = '';

  await expect(async () => {
    await page.goto('/library');
    await page.waitForLoadState('load');
    opener = (await tile(page).getAttribute('href')) ?? '';
    await page.locator(`main a[href="${opener}"]`).click();
    await expect(viewerImages(page)).toBeVisible({
      timeout: OPEN_TIME,
    });
  }).toPass();

  return opener;
};

/**
 * Closes the viewer.
 */
export const closeViewer = async (page: Page) => {
  await page.locator('#viewer-close').click();
  await expect(viewerImages(page)).toBeHidden();
};

/**
 * Moves the viewer to the image the link named `name` leads to, "Next image" or "Previous image", and waits until the
 * address names that image: the strip scrolls to it first, and a press on the star while it still moves lands on the
 * image that arrives under the pointer, not on the one it was aimed at.
 */
export const moveViewer = async (page: Page, name: string) => {
  const from = page.url();

  await imageViewer(page)
    .getByRole('link', {
      name,
    })
    .click();
  await expect(page, `the address, once the viewer moved to the image of "${name}"`).not.toHaveURL(from);
};

/**
 * Presses the star of the image the viewer shows, labelled `label`, and waits for it to be `pressed` or not.
 */
export const pressStar = async (page: Page, label: string, pressed: boolean) => {
  await page.locator(`button[aria-label="${label}"]`).click();
  await expect(page.locator('button[aria-pressed="true"]')).toHaveCount(pressed ? 1 : 0);
};

/**
 * Loads the library in the narrow window and scrolls it to its last image.
 */
export const scrollLibraryDown = async (page: Page) => {
  await page.setViewportSize(NARROW_WINDOW);
  await page.goto('/library');
  await expect(lastImage(page)).toBeAttached();
  await page.mouse.move(NARROW_WINDOW.width / 2, NARROW_WINDOW.height / 2);
  await page.mouse.wheel(0, SCROLL_DISTANCE);
  await expect(lastImage(page)).toBeInViewport();
};
