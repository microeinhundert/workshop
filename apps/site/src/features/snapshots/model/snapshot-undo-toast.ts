import { type SnapshotId, SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Option, pipe, Schema, String } from 'effect';

/**
 * What the id of the toast that offers to undo a rejection starts with, followed by the rejected snapshot's id.
 */
const PREFIX = 'snapshot-rejected:';

/**
 * The id of the toast that offers to undo the rejection of a snapshot: one per snapshot, so rejecting it again replaces
 * its toast.
 */
export const undoRejectionToastId = (id: SnapshotId) => {
  return pipe(PREFIX, String.concat(id));
};

/**
 * The snapshot whose rejection a toast offers to undo, none for any other toast.
 */
export const rejectedSnapshotOf = (toast: string): Option.Option<SnapshotId> => {
  return pipe(toast, Option.liftPredicate(String.startsWith(PREFIX)), Option.map(String.slice(PREFIX.length)), Option.flatMap(Schema.decodeUnknownOption(SnapshotIdSchema)));
};
