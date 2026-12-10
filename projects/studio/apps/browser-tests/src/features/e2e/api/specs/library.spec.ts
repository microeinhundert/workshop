import { expect, type Page, type Response, test } from '@playwright/test';
import { pipe, String } from 'effect';

import { hydrated } from '#src/shared/api/specs/hydrated.ts';
import { imageViewer, viewerImages } from '#src/shared/api/specs/image-viewer.ts';

/**
 * A completed image of the library, which opens the viewer.
 */
const READY_IMAGE = 'main a[data-state="ready"]';

/**
 * Every image of the listing, whatever its state.
 */
const ANY_IMAGE = 'main [data-state]';

/**
 * Whether a response answers the Studio RPC of a tag, such as the save of a favorite; the RPC client posts to `/rpc/`.
 */
const answersRpc = (tag: string) => {
  return (response: Response) => {
    return pipe(response.url(), String.endsWith('/rpc/')) && pipe(response.request().postData() ?? '', String.includes(`"tag":"${tag}"`));
  };
};

/**
 * Opens the viewer on the first completed image of the library, once its page has loaded and hydrated.
 */
const openViewer = async (page: Page) => {
  await page.goto('/library');
  await hydrated(page);
  await page.locator(READY_IMAGE).first().click();

  await expect(viewerImages(page)).toBeVisible();

  return imageViewer(page);
};

test('favorites an image in the viewer, which the favorites then list', async ({ page }) => {
  await page.goto('/library?filter=favorites');

  await expect(page.locator(ANY_IMAGE)).toHaveCount(0);

  const viewer = await openViewer(page);

  const saved = page.waitForResponse(answersRpc('Favorite'));

  await viewer.locator('button[aria-label="Favorite"]').click();

  await expect(viewer.locator('button[aria-pressed="true"]')).toBeVisible();

  await saved;

  await page.goto('/library?filter=favorites');

  await expect(page.locator(ANY_IMAGE)).toHaveCount(1);
});

test('deletes an image from the viewer once confirmed, which the library then no longer lists', async ({ page }) => {
  await page.goto('/library');

  const before = await page.locator(ANY_IMAGE).count();

  await openViewer(page);
  await page.locator('button[aria-label="Delete"]').first().click();

  const deleted = page.waitForResponse(answersRpc('DeleteGeneration'));

  await page
    .locator('#delete-dialog')
    .getByRole('button', {
      name: 'Delete image',
    })
    .click();

  await expect(page.locator('#delete-dialog')).toBeHidden();

  await deleted;

  await page.goto('/library');

  await expect(page.locator(ANY_IMAGE)).toHaveCount(before - 1);
});
