import { expect, type Locator, type Page, test } from '@playwright/test';
import { Array } from 'effect';

import { imageViewer, viewerImages } from '#src/shared/api/specs/image-viewer.ts';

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
 * Opens the viewer from the tile `tile` of the library, once its page has loaded, and returns the `href` of the tile
 * that opened it, which it clicks by that `href`: the tile `tile` names can be another one by the time it is clicked, as
 * the grid draws more tiles. A click that lands before the page is hydrated follows the image's link to its result page
 * instead, so the library is loaded and the tile clicked again until the viewer opens.
 */
const openViewerFrom = async (page: Page, tile: (page: Page) => Locator) => {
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

/**
 * Closes the viewer.
 */
const closeViewer = async (page: Page) => {
  await page.locator('#viewer-close').click();
  await expect(viewerImages(page)).toBeHidden();
};

/**
 * Moves the viewer to the image the link named `name` leads to, "Next image" or "Previous image", and waits until the
 * address names that image: the strip scrolls to it first, and a press on the star while it still moves lands on the
 * image that arrives under the pointer, not on the one it was aimed at.
 */
const moveViewer = async (page: Page, name: string) => {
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
const pressStar = async (page: Page, label: string, pressed: boolean) => {
  await page.locator(`button[aria-label="${label}"]`).click();
  await expect(page.locator('button[aria-pressed="true"]')).toHaveCount(pressed ? 1 : 0);
};

test('gives focus back to the tile that opened the viewer after a resize moved it far from the window', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await openViewerFrom(page, lastImage);

  await page.setViewportSize(NARROW_WINDOW);
  await expect(viewerImages(page)).toBeVisible();
  await closeViewer(page);

  await expect(page.locator(':focus'), 'focus after a resize without input in the viewer').toHaveAttribute('href', opener);
});

test('gives focus back to the tile that opened the viewer, not to the tile of the image shown at its close, after moving and pressing the star in the viewer and a resize', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await openViewerFrom(page, lastImage);

  await moveViewer(page, 'Previous image');
  await pressStar(page, 'Add to favorites', true);
  await pressStar(page, 'Remove from favorites', false);
  await page.setViewportSize(NARROW_WINDOW);
  await expect(viewerImages(page)).toBeVisible();
  await closeViewer(page);

  await expect(page.locator(':focus'), 'focus after input in the viewer and a resize').toHaveAttribute('href', opener);
});

/**
 * How many images the favorites listing is filled with: more than the narrow window shows at once, which is a few rows
 * of three tiles.
 */
const FAVORITE_COUNT = 12;

/**
 * How long the test that favorites {@link FAVORITE_COUNT} images gets, in milliseconds.
 */
const FAVORITING_TIME = 120_000;

/**
 * Favorites the image the viewer shows and moves on to the next one.
 */
const favoriteAndMoveOn = async (page: Page) => {
  await pressStar(page, 'Add to favorites', true);
  await moveViewer(page, 'Next image');
  await expect(page.locator('button[aria-pressed="true"]')).toHaveCount(0);
};

/**
 * Favorites the first {@link FAVORITE_COUNT} images of the library from the viewer, one after the other, and closes the
 * viewer.
 */
const favoriteFirstImages = async (page: Page) => {
  await openViewerFrom(page, firstImage);
  await Array.reduce(Array.range(1, FAVORITE_COUNT), Promise.resolve(), (done) => {
    return done.then(() => {
      return favoriteAndMoveOn(page);
    });
  });
  await closeViewer(page);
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
  test.setTimeout(FAVORITING_TIME);

  await page.goto('/library');
  await favoriteFirstImages(page);
  await scrollLibraryDown(page);

  await page
    .getByRole('link', {
      name: 'Favorites',
    })
    .click();

  await expect(page.getByText(/^\d+ images?/u)).toHaveText(`${FAVORITE_COUNT} images`);
  await expect(firstImage(page)).toBeInViewport();
  await expect(page.locator('main [role="list"]').first()).toHaveCSS('padding-top', '0px');
});
