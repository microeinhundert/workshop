import { expect } from '@playwright/test';

import { INVALID_BFL_KEY } from '#src/features/bfl/model/bfl-behaviour.ts';
import { CAPTURE_OPTIONS, captureTest } from '#src/features/capture/api/specs/capture-test.ts';
import { enterKey } from '#src/shared/api/specs/connection-form.ts';

captureTest.use(CAPTURE_OPTIONS);

captureTest('captures the pages of a signed-in user without a key, and connecting one', async ({ capture, page }) => {
  await capture.load('home', '/');
  await capture.load('library', '/library');
  await capture.load('groups', '/groups');
  await capture.load('connect', '/connect');

  await capture.interaction('connect-rejected', async () => {
    await enterKey(page, INVALID_BFL_KEY);
    await page.locator('#connect').click();

    await expect(page.locator('#key')).toHaveAttribute('aria-invalid', 'true');
  });

  await capture.interaction('connect-accepted', async () => {
    await enterKey(page, 'bfl-capture-key-0001');
    await page.locator('#connect').click();

    await expect(page.locator('#status')).toContainText('connected');
  });
});
