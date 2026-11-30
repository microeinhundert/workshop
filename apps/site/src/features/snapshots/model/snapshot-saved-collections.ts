import { Array, Schema } from 'effect';

import type { SnapshotCollection, SnapshotCollectionMembersSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The most collections a model is shown at once.
 */
export const MAX_SAVED_COLLECTIONS = 10;

/**
 * The most snapshots a model is shown of one collection.
 */
export const MAX_SAVED_COLLECTION_SNAPSHOTS = 10;

/**
 * A collection as a model reads it: its id and name, how many snapshots it holds and the newest of them as summaries,
 * at most {@link MAX_SAVED_COLLECTION_SNAPSHOTS}.
 */
export const SavedCollectionSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  name: Schema.String,
  size: Schema.Int,
  snapshots: Schema.Array(SnapshotSummarySchema),
});

/**
 * A collection as a model reads it, as {@link SavedCollectionSchema} decodes it.
 */
export type SavedCollection = typeof SavedCollectionSchema.Type;

/**
 * The collections a person made, newest first, as a model reads them: how many there are and at most
 * {@link MAX_SAVED_COLLECTIONS} of them.
 */
export const SavedCollectionsSchema = Schema.Struct({
  collectionCount: Schema.Int,
  collections: Schema.Array(SavedCollectionSchema),
});

/**
 * The collections a person made, as {@link SavedCollectionsSchema} decodes them.
 */
export type SavedCollections = typeof SavedCollectionsSchema.Type;

/**
 * A collection with its snapshots, as the person's collections hold them.
 */
type CollectionWithMembers = typeof SnapshotCollectionMembersSchema.Type;

/**
 * The collections a model reads: the newest of them with their newest snapshots as summaries, and their count.
 */
export const savedCollections = (collections: readonly SnapshotCollection[], listed: readonly CollectionWithMembers[]): SavedCollections => {
  return {
    collectionCount: collections.length,
    collections: Array.map(listed, ({ collection, members }) => {
      return {
        id: collection.id,
        name: collection.name,
        size: collection.size,
        snapshots: Array.map(Array.take(members, MAX_SAVED_COLLECTION_SNAPSHOTS), (member) => {
          return snapshotSummary(member.snapshot);
        }),
      };
    }),
  };
};
