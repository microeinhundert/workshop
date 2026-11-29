import { expect } from '@playwright/test';

import { CAPTURE_OPTIONS, test } from '#src/features/capture/api/specs/capture-test.ts';

test.use(CAPTURE_OPTIONS);

test('captures the pages of a user with a key and no images, and removing the key', async ({ capture, page }) => {
  await capture.load('home', '/');
  await capture.load('library', '/library');
  await capture.load('favorites', '/library?filter=favorites');
  await capture.load('groups', '/groups');
  await capture.load('connect-connected-notice', '/connect?notice=connected');
  await capture.load('connect-removed-notice', '/connect?notice=removed');
  await capture.load('connect', '/connect');

  await capture.interaction('connect-disconnected', async () => {
    await page.locator('#disconnect').click();
    await expect(page.locator('#status')).toContainText('removed');
  });
});
