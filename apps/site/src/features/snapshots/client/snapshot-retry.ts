import type { Command, Query } from '@effect/ui';
import { LookupTable } from '@studio/effect-kit';
import { Schema } from 'effect';

import { ListSnapshotFavorites } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';

/**
 * The lists of snapshots a page shows, which "Try again" loads again: the search, the favorites, the collections and one
 * collection's snapshots.
 */
export const SnapshotRetryListSchema = Schema.Literals(['collection', 'collections', 'favorites', 'search']);

/**
 * The query each list of snapshots is read with, which a retry of the list marks stale.
 */
const RETRIED_QUERIES = LookupTable.make<typeof SnapshotRetryListSchema.Type, readonly Query.Target[]>({
  collection: [ListSnapshotCollectionMembers],
  collections: [ListSnapshotCollections],
  favorites: [ListSnapshotFavorites],
  search: [SearchSnapshots],
});

/**
 * The runs of one retry queue, so a press during a run waits for it.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options of the command with which a page loads the query of a list of snapshots again, for the "Try again" of a
 * failed list. Its issuer declares a silent `Command.Service` from them: it does nothing itself, and its run marks every
 * entry of the list's query stale, which refetches each watched one, the failed one included.
 */
export const RETRY_SNAPSHOT_LIST = {
  args: {
    list: SnapshotRetryListSchema,
  },
  invalidates: ({ list }: { readonly list: typeof SnapshotRetryListSchema.Type }) => {
    return RETRIED_QUERIES.get(list);
  },
  mode: QUEUE,
};
