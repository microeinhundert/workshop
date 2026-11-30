import { expect, type Page, test } from '@playwright/test';
import { Array } from 'effect';

import { closeViewer, firstImage, moveViewer, openViewerFrom, pressStar, scrollLibraryDown } from '#src/shared/api/specs/library-grid.ts';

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

test('lists the favorites from their top after the whole library was scrolled down', async ({ page }) => {
  test.setTimeout(FAVORITING_TIME);

  await page.goto('/library');
  await test.step(`favorite the first ${FAVORITE_COUNT} images in the viewer`, () => {
    return favoriteFirstImages(page);
  });
  await test.step('scroll the library down to its last image', () => {
    return scrollLibraryDown(page);
  });

  await page
    .getByRole('link', {
      name: 'Favorites',
    })
    .click();

  await expect(page.getByText(/^\d+ images?/u)).toHaveText(`${FAVORITE_COUNT} images`);
  await expect(firstImage(page)).toBeInViewport();
  await expect(page.locator('main [role="list"]').first()).toHaveCSS('padding-top', '0px');
});
