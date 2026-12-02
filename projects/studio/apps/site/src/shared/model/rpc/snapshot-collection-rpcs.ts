import { Rpc } from 'effect/rpc';

import {
  SnapshotCollectionAdditionSchema,
  SnapshotCollectionMembersSchema,
  SnapshotCollectionNamingSchema,
  SnapshotCollectionRequestSchema,
  SnapshotCollectionSchema,
  SnapshotCollectionsSchema,
  SnapshotMembershipSchema,
  SnapshotMembershipsRequestSchema,
  SnapshotMembershipsSchema,
} from '#src/features/snapshots/model/snapshot-collections.ts';
import { STUDIO_FAILURES } from '#src/shared/model/rpc/rpc-failure-options.ts';

/**
 * The signed-in user's snapshot collections, newest first, each with the number of snapshots in it.
 */
export const ListSnapshotCollections = Rpc.make('ListSnapshotCollections', {
  ...STUDIO_FAILURES,
  success: SnapshotCollectionsSchema,
});

/**
 * One collection with its snapshots, newest first, each with the finder's record of it; it fails not found for a
 * collection that is none.
 */
export const ListSnapshotCollectionMembers = Rpc.make('ListSnapshotCollectionMembers', {
  ...STUDIO_FAILURES,
  payload: SnapshotCollectionRequestSchema,
  success: SnapshotCollectionMembersSchema,
});

/**
 * The collections a snapshot is in, so the lightbox shows them.
 */
export const ListSnapshotMemberships = Rpc.make('ListSnapshotMemberships', {
  ...STUDIO_FAILURES,
  payload: SnapshotMembershipsRequestSchema,
  success: SnapshotMembershipsSchema,
});

/**
 * Makes a collection under the id the browser minted; making it again changes nothing. It fails with a validation
 * failure once the person keeps the most collections there may be.
 */
export const CreateSnapshotCollection = Rpc.make('CreateSnapshotCollection', {
  ...STUDIO_FAILURES,
  payload: SnapshotCollectionNamingSchema,
  success: SnapshotCollectionRequestSchema,
});

/**
 * Renames a collection, answering it; it fails not found for a collection that is none.
 */
export const RenameSnapshotCollection = Rpc.make('RenameSnapshotCollection', {
  ...STUDIO_FAILURES,
  payload: SnapshotCollectionNamingSchema,
  success: SnapshotCollectionSchema,
});

/**
 * Deletes a collection with the snapshots in it; the favorites stay.
 */
export const DeleteSnapshotCollection = Rpc.make('DeleteSnapshotCollection', {
  ...STUDIO_FAILURES,
  payload: SnapshotCollectionRequestSchema,
  success: SnapshotCollectionRequestSchema,
});

/**
 * Adds a snapshot to a collection, storing the finder's record of it and never its bytes; adding it again changes
 * nothing.
 */
export const AddToSnapshotCollection = Rpc.make('AddToSnapshotCollection', {
  ...STUDIO_FAILURES,
  payload: SnapshotCollectionAdditionSchema,
  success: SnapshotMembershipSchema,
});

/**
 * Removes a snapshot from a collection; the favorite and the other collections keep it.
 */
export const RemoveFromSnapshotCollection = Rpc.make('RemoveFromSnapshotCollection', {
  ...STUDIO_FAILURES,
  payload: SnapshotMembershipSchema,
  success: SnapshotMembershipSchema,
});
