import { expect } from '@playwright/test';

import { CAPTURE_OPTIONS, test } from '#src/features/capture/api/specs/capture-test.ts';
import { expectLightboxDetails, lightboxControl, snapshotTile } from '#src/shared/api/specs/snapshot-gallery.ts';
import { routeSnapshotImages } from '#src/shared/api/specs/snapshot-images.ts';

test.use(CAPTURE_OPTIONS);

test('captures the Snapshot Finder’s gallery, a snapshot in its lightbox with its details, and a favorite', async ({ capture, page }) => {
  await routeSnapshotImages(page);
  await capture.load('snapshots', '/snapshots');

  await capture.interaction('snapshot-lightbox', async () => {
    await snapshotTile(page, 'Biergarten 1').click();
    await expectLightboxDetails(page, 'Biergarten 1');
  });

  await capture.interaction('snapshot-favorited', async () => {
    await lightboxControl(page, 'Close snapshot').click();
    await snapshotTile(page, 'Biergarten 2').press('f');
    await expect(snapshotTile(page, 'Biergarten 2')).toBeVisible();
  });

  await capture.load('snapshot-favorites', '/snapshots/favorites');
});
