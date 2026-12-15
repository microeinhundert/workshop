import { Function, HashSet, Option, Predicate } from 'effect';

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
 * Whether the change deletes a collection whose deletion is already in flight.
 */
export const isDeletionInFlight = (deleting: HashSet.HashSet<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return false;
  }

  return HashSet.has(deleting, change.id);
};

/**
 * The collections whose deletion is in flight once the change is requested: those before, and the one it deletes.
 */
export const startedDeletion = (deleting: HashSet.HashSet<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return deleting;
  }

  return HashSet.add(deleting, change.id);
};

/**
 * The collections whose deletion is in flight once a save of the choice ended: those before, without the collection
 * the choice deleted (the deletions of other collections may still be in flight).
 */
export const endedDeletion = (deleting: HashSet.HashSet<SnapshotCollectionId>, choice: SnapshotChoice) => {
  return Option.match(deletedCollectionId(choice), {
    onNone: Function.constant(deleting),
    onSome: (id) => {
      return HashSet.remove(deleting, id);
    },
  });
};
