import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Option, Schema } from 'effect';

import type { SnapshotCollection, SnapshotMembership } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A collection as the lightbox shows it for the snapshot it holds: its id and name, and whether the snapshot is in it.
 */
export const CollectionMarkSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  isMember: Schema.Boolean,
  name: Schema.String,
});

/**
 * A collection marked for a snapshot, as {@link CollectionMarkSchema} decodes it.
 */
export type CollectionMark = typeof CollectionMarkSchema.Type;

/**
 * The collections marked with whether the snapshot of an id is in them, in the order of the collections; none is
 * a member while no snapshot is named.
 */
export const collectionMarks = (collections: readonly SnapshotCollection[], memberships: readonly SnapshotMembership[], id: Option.Option<SnapshotId>): readonly CollectionMark[] => {
  return Array.map(collections, (collection) => {
    return {
      id: collection.id,
      isMember: Option.exists(id, (snapshotId) => {
        return Array.some(memberships, (membership) => {
          return membership.collectionId === collection.id && membership.snapshotId === snapshotId;
        });
      }),
      name: collection.name,
    };
  });
};
