import type { SnapshotId } from '@microeinhundert/studio-image-search';
import { Context, DateTime, Effect, Layer } from 'effect';

import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import { requireAddedToCollection, requireRoomForCollection, requireSnapshotCollection } from '#src/features/snapshots/model/snapshot-collection-rule.ts';
import { MAX_COLLECTION_MEMBERS, type SnapshotCollectionAddition, type SnapshotMembership } from '#src/features/snapshots/model/snapshot-collections.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

/**
 * Makes a collection under the id the browser minted, which a repeat of the request leaves as it is.
 */
const createSnapshotCollection = Effect.fn('Snapshots.createSnapshotCollection')(function* (id: SnapshotCollectionId, name: string) {
  const snapshotCollections = yield* SnapshotCollections;
  const now = yield* DateTime.now;
  const created = yield* snapshotCollections.create(id, name, now);

  yield* domain(() => {
    return requireRoomForCollection(created);
  });

  return {
    id,
  };
});

/**
 * Renames a collection, failing not found for one that is none.
 */
const renameSnapshotCollection = Effect.fn('Snapshots.renameSnapshotCollection')(function* (id: SnapshotCollectionId, name: string) {
  const snapshotCollections = yield* SnapshotCollections;
  const renamed = yield* snapshotCollections.rename(id, name);

  return yield* domain(() => {
    return requireSnapshotCollection(renamed);
  });
});

/**
 * Deletes a collection with its members; the favorites stay.
 */
const deleteSnapshotCollection = Effect.fn('Snapshots.deleteSnapshotCollection')(function* (id: SnapshotCollectionId) {
  const snapshotCollections = yield* SnapshotCollections;
  yield* snapshotCollections.delete(id);

  return {
    id,
  };
});

/**
 * Adds a snapshot to a collection with the finder's record of it; one already in it stays as it was added. It fails
 * not found for a collection that is none and with a validation failure for one that keeps the most snapshots there
 * may be.
 */
const addToSnapshotCollection = Effect.fn('Snapshots.addToSnapshotCollection')(function* (addition: SnapshotCollectionAddition) {
  const snapshotCollections = yield* SnapshotCollections;
  const now = yield* DateTime.now;
  const outcome = yield* snapshotCollections.add(addition, now);

  yield* domain(() => {
    return requireAddedToCollection(outcome);
  });

  return {
    collectionId: addition.collectionId,
    snapshotId: addition.snapshot.id,
  };
});

/**
 * Removes a snapshot from a collection, leaving the favorite and the other collections as they are.
 */
const removeFromSnapshotCollection = Effect.fn('Snapshots.removeFromSnapshotCollection')(function* (membership: SnapshotMembership) {
  const snapshotCollections = yield* SnapshotCollections;
  yield* snapshotCollections.remove(membership.collectionId, membership.snapshotId);

  return membership;
});

/**
 * The collections, newest first.
 */
const listSnapshotCollections = Effect.fn('Snapshots.listSnapshotCollections')(function* () {
  const snapshotCollections = yield* SnapshotCollections;

  return {
    collections: yield* snapshotCollections.list,
  };
});

/**
 * A collection with its snapshots, failing not found for one that is none.
 */
const listSnapshotCollectionMembers = Effect.fn('Snapshots.listSnapshotCollectionMembers')(function* (id: SnapshotCollectionId) {
  const snapshotCollections = yield* SnapshotCollections;
  const found = yield* snapshotCollections.members(id, MAX_COLLECTION_MEMBERS);

  return yield* domain(() => {
    return requireSnapshotCollection(found);
  });
});

/**
 * The collections a snapshot is in.
 */
const listSnapshotMemberships = Effect.fn('Snapshots.listSnapshotMemberships')(function* (snapshotId: SnapshotId) {
  const snapshotCollections = yield* SnapshotCollections;

  return {
    memberships: yield* snapshotCollections.memberships(snapshotId),
  };
});

/**
 * Builds the use cases, which hold no collaborator: the signed-in user's repository is resolved per call.
 */
const make = Effect.succeed({
  addToSnapshotCollection,
  createSnapshotCollection,
  deleteSnapshotCollection,
  listSnapshotCollectionMembers,
  listSnapshotCollections,
  listSnapshotMemberships,
  removeFromSnapshotCollection,
  renameSnapshotCollection,
});

/**
 * The use cases on the person's snapshot collections. Each resolves the signed-in user's repository per call.
 */
export class SnapshotCollectionService extends Context.Service<SnapshotCollectionService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-collection-service/SnapshotCollectionService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
