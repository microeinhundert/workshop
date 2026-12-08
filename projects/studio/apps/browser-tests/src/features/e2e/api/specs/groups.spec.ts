import { expect, type Page, test } from '@playwright/test';

import { linkOf } from '#src/shared/api/specs/page-links.ts';

/**
 * A group of the groups page, which opens the group's page.
 */
const GROUP = 'main a[href*="/groups/"]';

/**
 * Repeats the first completed image of the library from its result page.
 */
const repeatFirstImage = async (page: Page) => {
  await page.goto('/library');
  await page.goto(await linkOf(page, 'main a[data-state="ready"]'));
  await page.locator('button[aria-label="Details"]').click();
  await page.locator('#repeat').click();
  await page.locator('#repeat-confirm').click();

  await expect(page.locator('#repeat-notice')).not.toBeEmpty();
};

test('repeats a result into a group, which the groups list and whose images complete on its page', async ({ page }) => {
  await page.goto('/groups');

  const before = await page.locator(GROUP).count();

  await repeatFirstImage(page);

  await expect(async () => {
    await page.goto('/groups');

    await expect(page.locator(GROUP)).toHaveCount(before + 1);
  }).toPass();

  await page.locator(GROUP).first().click();

  await expect(async () => {
    await page.reload();

    await expect(page.locator('main [data-state="ready"]').first()).toBeVisible();
    await expect(page.locator('main [data-state="generating"]')).toHaveCount(0);
  }).toPass();
});
