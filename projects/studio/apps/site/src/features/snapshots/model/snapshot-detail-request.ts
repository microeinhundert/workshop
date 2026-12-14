import { SnapshotIdSchema } from '@microeinhundert/studio-image-search';
import { Schema } from 'effect';

/**
 * What the detail of one snapshot is asked by: its snapshot id, which the lightbox takes from the address
 * (`?snapshot=`).
 */
export const SnapshotDetailRequestSchema = Schema.Struct({
  id: SnapshotIdSchema,
});
