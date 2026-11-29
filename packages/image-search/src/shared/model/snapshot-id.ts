import { Schema } from 'effect';

/**
 * The providers a snapshot can come from.
 */
export const SnapshotProviderNameSchema = Schema.Literals(['commons']);

/**
 * A provider a snapshot can come from, as {@link SnapshotProviderNameSchema} decodes it.
 */
export type SnapshotProviderName = typeof SnapshotProviderNameSchema.Type;

/**
 * The canonical id of a snapshot: its provider and the provider's own stable id of the photograph, as
 * `<provider>:<providerId>` (`commons:128734512`). It survives a file rename at the provider.
 */
export const SnapshotIdSchema = Schema.String.check(Schema.isPattern(/^commons:[1-9][0-9]*$/u)).pipe(Schema.brand('SnapshotId'));

/**
 * The canonical id of a snapshot, as {@link SnapshotIdSchema} decodes it.
 */
export type SnapshotId = typeof SnapshotIdSchema.Type;
