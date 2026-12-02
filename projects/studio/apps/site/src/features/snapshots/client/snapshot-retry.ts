import type { Command, Query } from '@effect/ui';
import { SnapshotFiltersSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { Schema } from 'effect';

import { ListSnapshotFavorites } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotCollectionRequestSchema } from '#src/features/snapshots/model/snapshot-collections.ts';

/**
 * The list of snapshots a page failed to load, which "Try again" loads again: one collection's snapshots by its id, the
 * collections, the favorites, or the search under the filters it ran with.
 */
export const SnapshotRetryTargetSchema = Schema.TaggedUnion({
  Collection: SnapshotCollectionRequestSchema.fields,
  Collections: {},
  Favorites: {},
  Search: {
    filters: SnapshotFiltersSchema,
  },
});

/**
 * A list of snapshots "Try again" loads again.
 */
export type SnapshotRetryTarget = typeof SnapshotRetryTargetSchema.Type;

/**
 * The one entry a retry marks stale: the collection's members under its id, the search under its filters, and the
 * collections or the favorites, whose queries take no arguments and so hold one entry each.
 */
const retriedEntries = SnapshotRetryTargetSchema.match({
  Collection: ({ id }): readonly Query.Target[] => {
    return [
      ListSnapshotCollectionMembers.entry({
        id,
      }),
    ];
  },
  Collections: (): readonly Query.Target[] => {
    return [ListSnapshotCollections];
  },
  Favorites: (): readonly Query.Target[] => {
    return [ListSnapshotFavorites];
  },
  Search: ({ filters }): readonly Query.Target[] => {
    return [SearchSnapshots.entry(filters)];
  },
});

/**
 * How runs of a retry are scheduled: one after the other.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options of the Snapshot Finder's retry: the list it loads again, whose entry its run marks stale, which refetches
 * it.
 */
export const RETRY_SNAPSHOT_LIST = {
  args: {
    target: SnapshotRetryTargetSchema,
  },
  invalidates: ({ target }: { readonly target: SnapshotRetryTarget }) => {
    return retriedEntries(target);
  },
  mode: QUEUE,
};
