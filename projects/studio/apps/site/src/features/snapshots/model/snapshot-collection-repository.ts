import type { SnapshotId } from '@microeinhundert/studio-image-search';
import { Context, type DateTime, type Option } from 'effect';

import type { SnapshotCollection, SnapshotCollectionAddition, SnapshotCollectionAdditionOutcome, SnapshotCollectionMembersSchema, SnapshotMembership } from '#src/features/snapshots/model/snapshot-collections.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that keeps the snapshot collections of the signed-in user, never their bytes: a collection is a name, and a
 * member is the finder's record of a snapshot with the time it was added, whatever the favorites hold of it.
 * - creating a collection answers it, or none when the person keeps `MAX_COLLECTIONS` collections already and the id is
 *   new, and under an id that exists changes nothing, and adding a snapshot to a collection that holds it changes
 *   nothing, so a repeated save leaves the first one; an addition answers whether the collection holds the snapshot,
 *   keeps `MAX_COLLECTION_MEMBERS` others or is none;
 * - reading a collection answers it with its size and its newest members, at most the limit asked for, or none for one
 *   that is none;
 * - renaming answers the collection, or none for one that is none;
 * - removing a snapshot from a collection touches no other collection and no favorite;
 * - deleting a collection deletes its members with it in one atomic batch, and never a favorite.
 * Every write is one idempotent statement or one batch.
 */
export interface SnapshotCollectionRepository {
  readonly add: (addition: SnapshotCollectionAddition, now: DateTime.Utc) => Operation<SnapshotCollectionAdditionOutcome>;
  readonly create: (id: SnapshotCollectionId, name: string, now: DateTime.Utc) => Operation<Option.Option<SnapshotCollection>>;
  readonly delete: (id: SnapshotCollectionId) => Operation<void>;
  readonly list: Operation<readonly SnapshotCollection[]>;
  readonly members: (id: SnapshotCollectionId, limit: number) => Operation<Option.Option<typeof SnapshotCollectionMembersSchema.Type>>;
  readonly memberships: (snapshotId: SnapshotId) => Operation<readonly SnapshotMembership[]>;
  readonly remove: (collectionId: SnapshotCollectionId, snapshotId: SnapshotId) => Operation<void>;
  readonly rename: (id: SnapshotCollectionId, name: string) => Operation<Option.Option<SnapshotCollection>>;
}

/**
 * The signed-in user's snapshot collections. Request-scoped: each request provides the one bound to its own user.
 *
 * @effect-leakable-service
 */
export class SnapshotCollections extends Context.Service<SnapshotCollections, SnapshotCollectionRepository>()('@microeinhundert/studio-site/features/snapshots/model/snapshot-collection-repository/SnapshotCollections') {}
