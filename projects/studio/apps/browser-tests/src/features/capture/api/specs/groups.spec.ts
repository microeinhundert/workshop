import { expect, type Page } from '@playwright/test';
import { Array, Function, Option, pipe } from 'effect';

import { CAPTURE_OPTIONS, captureTest } from '#src/features/capture/api/specs/capture-test.ts';
import { linkOf } from '#src/shared/api/specs/page-links.ts';

captureTest.use(CAPTURE_OPTIONS);

/**
 * A group of the groups page, which opens the group's page.
 */
const GROUP = 'main a[href*="/groups/"]';

/**
 * The addresses of the groups the groups page lists.
 */
const groupLinks = async (page: Page) => {
  await page.goto('/groups');

  const links = await page.locator(GROUP).all();

  return await Promise.all(
    Array.map(links, async (link) => {
      return (await link.getAttribute('href')) ?? '';
    }),
  );
};

/**
 * Repeats the first completed image of the library, which forms a completed group with it, and returns the group's
 * address: the group the groups page lists that it did not list before.
 */
const completedGroup = async (page: Page) => {
  const before = await groupLinks(page);

  await page.goto('/library');
  await page.goto(await linkOf(page, 'main a[data-state="ready"]'));
  await page.locator('button[aria-label="Details"]').click();
  await page.locator('#repeat').click();
  await page.locator('#repeat-confirm').click();

  await expect(page.locator('#repeat-notice')).not.toBeEmpty();
  await expect
    .poll(() => {
      return groupLinks(page);
    })
    .toHaveLength(before.length + 1);

  const after = await groupLinks(page);

  return pipe(Array.difference(after, before), Array.head, Option.getOrElse(Function.constant('/groups')));
};

captureTest('captures the groups and a group in progress', async ({ capture, page }) => {
  await capture.load('groups', '/groups');
  await capture.load('group-in-progress', await linkOf(page, GROUP));
});

captureTest('captures a completed group, made by repeating a result, and its addition dialog', async ({ capture, page }) => {
  const groupPath = await completedGroup(page);

  // The groups page reads each group's saved summary, which a poll of its images refreshes and the listing never makes:
  // the group's own page polls, so it is opened first and the card then says "N ready" like the group does.
  await page.goto(groupPath);

  await expect(page.locator('main')).toContainText('2 ready', {
    timeout: 30_000,
  });
  await expect
    .poll(
      async () => {
        await page.goto('/groups');

        return await page.locator(`main a[href="${groupPath}"]`).textContent();
      },
      {
        timeout: 30_000,
      },
    )
    .not.toContain(' of ');

  await capture.load('groups-with-completed', '/groups');
  await capture.load('group-completed', groupPath);

  await capture.interaction('addition-dialog', async () => {
    await page.locator('#add-images').click();

    await expect(page.getByRole('dialog').locator('#addition-title')).toBeVisible();
  });
});
