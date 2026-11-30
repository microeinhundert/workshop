import { Schema } from 'effect';

/**
 * The providers a snapshot can come from.
 */
export const SnapshotProviderNameSchema = Schema.Literals(['commons', 'openverse', 'flickr']);

/**
 * A provider a snapshot can come from, as {@link SnapshotProviderNameSchema} decodes it.
 */
export type SnapshotProviderName = typeof SnapshotProviderNameSchema.Type;

/**
 * The canonical id of a snapshot: its provider and the provider's own stable id of the photograph, as
 * `<provider>:<providerId>`: a Commons page id (`commons:128734512`, which survives a file rename) or an Openverse
 * UUID (`openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c`) or a Flickr photo id (`flickr:53012345678`).
 */
export const SnapshotIdSchema = Schema.String.check(Schema.isPattern(/^(?:commons:[1-9][0-9]*|flickr:[1-9][0-9]{0,19}|openverse:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/u)).pipe(Schema.brand('SnapshotId'));

/**
 * The canonical id of a snapshot, as {@link SnapshotIdSchema} decodes it.
 */
export type SnapshotId = typeof SnapshotIdSchema.Type;
