import { expect } from '@playwright/test';

import { CAPTURE_OPTIONS, captureTest } from '#src/features/capture/api/specs/capture-test.ts';
import { askToDeleteCollection, makeCollection } from '#src/shared/api/specs/snapshot-collections.ts';

captureTest.use(CAPTURE_OPTIONS);

captureTest('captures the pages of a user with a key and no images, and removing the key', async ({ capture, page }) => {
  await capture.load('home', '/');
  await capture.load('library', '/library');
  await capture.load('favorites', '/library?filter=favorites');
  await capture.load('groups', '/groups');
  await capture.load('connect-connected-notice', '/connect?notice=connected');
  await capture.load('connect', '/connect');

  await capture.interaction('connect-disconnected', async () => {
    await page.locator('#disconnect').click();

    await expect(page.locator('#status')).toContainText('removed');
  });

  await capture.load('connect-removed-notice', '/connect?notice=removed');
});

captureTest('captures the Snapshot Finder’s empty favorites and a collection with its delete dialog', async ({ capture, page }) => {
  await capture.load('snapshot-favorites', '/snapshots/favorites');
  await capture.load('snapshot-collections', '/snapshots/collections');

  await capture.interaction('snapshot-collection', async () => {
    await makeCollection(page, 'Summer streets');
  });

  await capture.interaction('snapshot-collection-delete-dialog', async () => {
    await askToDeleteCollection(page);
  });
});
