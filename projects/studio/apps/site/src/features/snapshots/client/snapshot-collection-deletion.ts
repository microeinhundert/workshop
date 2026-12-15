import { Option, Predicate } from 'effect';

import type { SnapshotChoice } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import type { SnapshotCollectionChoice } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

/**
 * The collection a choice deletes, none for any other choice.
 */
export const deletedCollectionId = (choice: SnapshotChoice): Option.Option<SnapshotCollectionId> => {
  if (!Predicate.isTagged(choice, 'Collection') || !Predicate.isTagged(choice.change, 'Delete')) {
    return Option.none();
  }

  return Option.some(choice.change.id);
};

/**
 * Whether the change deletes the collection whose deletion is already in flight.
 */
export const isDeletionInFlight = (deleting: Option.Option<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return false;
  }

  return Option.contains(deleting, change.id);
};

/**
 * The collection whose deletion is in flight once the change is requested: the one it deletes, else the one before.
 */
export const startedDeletion = (deleting: Option.Option<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return deleting;
  }

  return Option.some(change.id);
};

/**
 * The collection whose deletion is in flight once a save of the choice ended: none when the choice deleted that
 * collection, else the one before (the deletion of an earlier collection may end while a later one is in flight).
 */
export const endedDeletion = (deleting: Option.Option<SnapshotCollectionId>, choice: SnapshotChoice) => {
  const endedId = deletedCollectionId(choice);

  if (!Option.isSome(endedId) || !Option.contains(deleting, endedId.value)) {
    return deleting;
  }

  return Option.none<SnapshotCollectionId>();
};
