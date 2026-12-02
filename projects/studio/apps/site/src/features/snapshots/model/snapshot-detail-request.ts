import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

/**
 * What the detail of one snapshot is asked by: its snapshot id, which the lightbox takes from the address
 * (`?snapshot=`).
 */
export const SnapshotDetailRequestSchema = Schema.Struct({
  id: SnapshotIdSchema,
});

/**
 * What the detail of one snapshot is asked by, as {@link SnapshotDetailRequestSchema} decodes it.
 */
export type SnapshotDetailRequest = typeof SnapshotDetailRequestSchema.Type;
