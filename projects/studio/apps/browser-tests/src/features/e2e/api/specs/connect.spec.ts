import { expect, type Page, test } from '@playwright/test';

import { INVALID_BFL_KEY } from '#src/features/bfl/model/bfl-behaviour.ts';
import { enterKey } from '#src/shared/api/specs/connection-form.ts';

/**
 * Submits a key on the connection page.
 */
const connect = async (page: Page, key: string) => {
  await enterKey(page, key);
  await page.locator('#connect').click();
};

test('rejects a key BFL refuses and connects one it accepts, which stays across visits', async ({ page }) => {
  await page.goto('/connect');

  await connect(page, INVALID_BFL_KEY);

  await expect(page.locator('#key')).toHaveAttribute('aria-invalid', 'true');

  await connect(page, 'bfl-e2e-key-0001');

  await expect(page.locator('#status')).toContainText('connected');

  await page.reload();

  await expect(page.locator('#disconnect')).toBeVisible();
});

test('removes a connected key, which stays removed across visits', async ({ page }) => {
  await page.goto('/connect');
  await connect(page, 'bfl-e2e-key-0002');

  await expect(page.locator('#status')).toContainText('connected');

  await page.locator('#disconnect').click();

  await expect(page.locator('#status')).toContainText('removed');

  await page.reload();

  await expect(page.locator('#connect')).toBeVisible();
});
