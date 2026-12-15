import { SnapshotIdSchema } from '@microeinhundert/studio-image-search';
import { Schema, Struct } from 'effect';

import { SnapshotRejectionChoiceSchema } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * What a rejection's save writes: the snapshot's id, whether it is rejected, as a bit, and the time of the press.
 */
export const RejectionWriteSchema = Schema.Struct({
  chosenAt: SnapshotRejectionChoiceSchema.fields.chosenAt,
  id: SnapshotIdSchema,
  rejected: Schema.BooleanFromBit,
});

/**
 * The row a rejection's save answers: whether the snapshot is rejected, as a bit.
 */
export const RejectionStateRowSchema = RejectionWriteSchema.mapFields(Struct.pick(['rejected']));
