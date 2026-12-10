import { Component } from '@effect/ui';
import type { Layer } from 'effect';

import type { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { CopySnapshotId, RetrySnapshotList, SaveSnapshotChoice } from '#src/pages/snapshots/snapshots-page/snapshots-page-commands.ts';
import { SNAPSHOTS_PAGE_LIST_LAYERS } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';

/**
 * The snapshots page with the page's own layers (`SNAPSHOTS_PAGE_LIST_LAYERS`, `CopySnapshotId`, `RetrySnapshotList`
 * and `SaveSnapshotChoice`) and the given layer in place of its `SearchSnapshots`, so a new query of the page needs no
 * change here.
 *
 * A layer the page needs that is missing makes the page render as an empty element without naming the service, so the
 * test that renders it provides what the page's layers leave open: a `Clipboard` (`recordingClipboard`, which
 * `CopySnapshotId` writes through) and whatever the entry provides, the `ToastProvider` among them.
 */
export const searchingSnapshotsPage = (search: Layer.Layer<SearchSnapshots>) => {
  return SnapshotsPageNoDeps.pipe(Component.provide([...SNAPSHOTS_PAGE_LIST_LAYERS, CopySnapshotId.layer, RetrySnapshotList.layer, SaveSnapshotChoice.layer, search]));
};
