import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { Array, Result, Schema } from 'effect';

import type { SnapshotCollection, SnapshotCollectionMembersSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { isShownUnder, snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';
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
 * at most {@link MAX_SAVED_COLLECTION_SNAPSHOTS}, those the saved licence mode allows.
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
 * A collection with its newest snapshots, as the person's collections hold them.
 */
export type CollectionWithMembers = typeof SnapshotCollectionMembersSchema.Type;

/**
 * The snapshots of a collection's newest members that the licence mode allows a model to be shown.
 */
const shownIn = (mode: LicenceMode, { members }: CollectionWithMembers) => {
  return Array.filterMap(members, ({ snapshot }) => {
    if (!isShownUnder(mode, snapshot)) {
      return Result.failVoid;
    }

    return Result.succeed(snapshot);
  });
};

/**
 * How many of a collection's newest snapshots the licence mode does not allow a model to be shown.
 */
export const hiddenInCollection = (mode: LicenceMode, listed: CollectionWithMembers) => {
  return listed.members.length - shownIn(mode, listed).length;
};

/**
 * The collections a model reads: the newest of them with their newest snapshots the licence mode allows, as summaries,
 * and their count.
 */
export const savedCollections = (collections: readonly SnapshotCollection[], listed: readonly CollectionWithMembers[], mode: LicenceMode): SavedCollections => {
  return {
    collectionCount: collections.length,
    collections: Array.map(listed, (found) => {
      return {
        id: found.collection.id,
        name: found.collection.name,
        size: found.collection.size,
        snapshots: Array.map(shownIn(mode, found), snapshotSummary),
      };
    }),
  };
};
