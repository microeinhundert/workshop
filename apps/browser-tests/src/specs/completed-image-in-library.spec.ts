import { expect } from '@playwright/test';

import { imageViewer, viewerImages } from '#src/specs/image-viewer.ts';
import { test } from '#src/specs/recorded-test.ts';

test('shows the completed image in the library and opens it in the viewer', async ({ page, rest }) => {
  await page.goto('/');

  await expect(
    page.getByText('1 image', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator('main a[data-state="ready"] img')).toHaveJSProperty('complete', true);
  await rest();

  await page.locator('main a[data-state="ready"]').click();

  const viewer = imageViewer(page);

  await expect(viewerImages(page)).toBeVisible();
  await expect(viewer.getByRole('img').first()).toHaveJSProperty('complete', true);
});
