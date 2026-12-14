import { Schema } from 'effect';

import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Longest snapshot id an attach request may name; a longer text is no id, and a refusal need not repeat it.
 */
const MAX_SNAPSHOT_ID_LENGTH = 200;

/**
 * A request to attach a snapshot as a draft's scene: the draft, the snapshot's id as the caller wrote it, which the use
 * case checks so that a malformed one fails with a message naming it (the cap on its length is enforced where a
 * boundary decodes the request, not by the use case, which takes the text as it is). Its rights are checked against
 * the person's saved licence mode; no request names one.
 */
export const SnapshotSceneRequestSchema = Schema.Struct({
  draftId: DraftIdSchema,
  snapshotId: Schema.String.check(Schema.isMaxLength(MAX_SNAPSHOT_ID_LENGTH)),
});

/**
 * A request to attach a snapshot as a draft's scene, as {@link SnapshotSceneRequestSchema} decodes it.
 */
export type SnapshotSceneRequest = typeof SnapshotSceneRequestSchema.Type;
