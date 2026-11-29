import { Schema } from 'effect';

import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * Where a search starts: after the page whose cursor it names, or at its first page.
 */
export const SnapshotSearchStartSchema = Schema.Struct({
  cursor: Schema.optionalKey(SnapshotCursorSchema),
});

/**
 * Where a search starts, as {@link SnapshotSearchStartSchema} decodes it.
 */
export type SnapshotSearchStart = typeof SnapshotSearchStartSchema.Type;

/**
 * One page of a search: the snapshots that passed its filters, in the provider's order, and the cursor of the next
 * page while the provider has more.
 */
export const SnapshotPageSchema = Schema.Struct({
  nextCursor: Schema.optionalKey(SnapshotCursorSchema),
  snapshots: Schema.Array(SnapshotSchema),
});

/**
 * One page of a search, as {@link SnapshotPageSchema} decodes it.
 */
export type SnapshotPage = typeof SnapshotPageSchema.Type;
