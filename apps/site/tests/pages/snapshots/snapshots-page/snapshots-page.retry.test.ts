import { Query } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';

import { ListSnapshotCollectionMembers } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SnapshotRetryTargetSchema } from '#src/features/snapshots/client/snapshot-retry.ts';
import { RetrySnapshotList } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The collection whose snapshots failed to load.
 */
const SUMMER = SnapshotCollectionIdSchema.make('summer');

/**
 * Another collection, whose snapshots loaded.
 */
const WINTER = SnapshotCollectionIdSchema.make('winter');

describe('Snapshot list retry', () => {
  it('loads again only the snapshots of the collection that failed', () => {
    const retry = RetrySnapshotList.make({
      targets: [
        SnapshotRetryTargetSchema.cases.Collection.make({
          id: SUMMER,
        }),
      ],
    });

    assert.deepStrictEqual(
      [
        Query.invalidatesEntry(retry, ListSnapshotCollectionMembers, {
          id: SUMMER,
        }),
        Query.invalidatesEntry(retry, ListSnapshotCollectionMembers, {
          id: WINTER,
        }),
      ],
      [true, false],
    );
  });

  it('loads nothing again when it names no list, as while the list is fetching already', () => {
    const retry = RetrySnapshotList.make({
      targets: [],
    });

    assert.isFalse(
      Query.invalidatesEntry(retry, ListSnapshotCollectionMembers, {
        id: SUMMER,
      }),
    );
  });
});
