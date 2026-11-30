import { expect, test } from '@playwright/test';
import { Array } from 'effect';

import { viewerImages } from '#src/shared/api/specs/image-viewer.ts';
import { closeViewer, lastImage, moveViewer, NARROW_WINDOW, openViewerFrom, pressStar, recordFocusAtClose, WIDE_WINDOW } from '#src/shared/api/specs/library-grid.ts';

test('gives focus back to the tile that opened the viewer after a resize moved it far from the window', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await test.step('open the viewer from the last tile', () => {
    return openViewerFrom(page, lastImage);
  });

  await test.step('resize the window to a narrow one', async () => {
    await page.setViewportSize(NARROW_WINDOW);
    await expect(viewerImages(page)).toBeVisible();
  });
  await test.step('close the viewer', () => {
    return closeViewer(page);
  });

  await expect(page.locator(':focus'), 'focus after a resize without input in the viewer').toHaveAttribute('href', opener);
});

test('gives focus back to the tile that opened the viewer, not to the tile of the image shown at its close, after moving and pressing the star in the viewer and a resize', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await test.step('open the viewer from the last tile', () => {
    return openViewerFrom(page, lastImage);
  });

  await test.step('move to the previous image', () => {
    return moveViewer(page, 'Previous image');
  });
  await test.step('add the image to the favorites', () => {
    return pressStar(page, 'Add to favorites', true);
  });
  await test.step('remove the image from the favorites', () => {
    return pressStar(page, 'Remove from favorites', false);
  });
  await test.step('resize the window to a narrow one', async () => {
    await page.setViewportSize(NARROW_WINDOW);
    await expect(viewerImages(page)).toBeVisible();
  });
  await test.step('close the viewer', () => {
    return closeViewer(page);
  });

  await expect(page.locator(':focus'), 'focus after input in the viewer and a resize').toHaveAttribute('href', opener);
});

test('gives focus back to the tile that opened the viewer when Escape closes it after a resize moved the tile out of range', async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await test.step('open the viewer from the last tile', () => {
    return openViewerFrom(page, lastImage);
  });

  await test.step('resize the window to a narrow one', async () => {
    await page.setViewportSize(NARROW_WINDOW);
    await expect(viewerImages(page)).toBeVisible();
  });
  await test.step('close the viewer with Escape', async () => {
    await page.keyboard.press('Escape');
    await expect(viewerImages(page)).toBeHidden();
  });

  await expect(page.locator(':focus'), 'focus after Escape closed the viewer following a resize').toHaveAttribute('href', opener);
});

test('has focus inside the viewer when the request to close it commits, so the grid takes none before the viewer hands it back', async ({ page }) => {
  const focusAtClose = await recordFocusAtClose(page);
  await page.setViewportSize(WIDE_WINDOW);

  const opener = await test.step('open the viewer from the last tile', () => {
    return openViewerFrom(page, lastImage);
  });

  await test.step('close the viewer with Escape', async () => {
    await page.keyboard.press('Escape');
    await expect(viewerImages(page)).toBeHidden();
  });

  const atClose = focusAtClose();

  expect(atClose, 'a dialog was marked closed').not.toHaveLength(0);
  expect(
    Array.filter(atClose, (focus) => {
      return focus !== 'div in dialog';
    }),
    'what had focus outside the viewer as it was marked closed',
  ).toEqual([]);
  await expect(page.locator(':focus'), 'focus after Escape closed the viewer').toHaveAttribute('href', opener);
});
