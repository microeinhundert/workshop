import type { Command, Query } from '@effect/ui';
import { SnapshotFiltersSchema } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { Array, Schema } from 'effect';

import { ListSnapshotFavorites } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotCollectionRequestSchema } from '#src/features/snapshots/model/snapshot-collections.ts';

/**
 * The list of snapshots a page failed to load, which "Try again" loads again: one collection's snapshots by its id, the
 * collections, the favorites, or the search under the filters it ran with.
 */
export const SnapshotRetryTargetSchema = Schema.Union([
  Schema.TaggedStruct('Collection', SnapshotCollectionRequestSchema.fields),
  Schema.TaggedStruct('Collections', {}),
  Schema.TaggedStruct('Favorites', {}),
  Schema.TaggedStruct('Search', {
    filters: SnapshotFiltersSchema,
  }),
]).pipe(Schema.toTaggedUnion('_tag'));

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
 * The options of the Snapshot Finder's retry: the lists it loads again, whose entries its run marks stale, which
 * refetches them. A retry of no list, issued while the list's query is fetching already, marks nothing, so a second
 * press does not restart that fetch.
 */
export const RETRY_SNAPSHOT_LIST = {
  args: {
    targets: Schema.Array(SnapshotRetryTargetSchema),
  },
  invalidates: ({ targets }: { readonly targets: readonly SnapshotRetryTarget[] }) => {
    return Array.flatMap(targets, retriedEntries);
  },
  mode: QUEUE,
};
