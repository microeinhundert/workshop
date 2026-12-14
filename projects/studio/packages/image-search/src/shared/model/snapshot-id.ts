import { pipe, Schema, String } from 'effect';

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

/**
 * The text of the id a provider's own id of a photograph makes (`<provider>:<providerId>`), which is a snapshot id
 * when {@link SnapshotIdSchema} accepts it.
 */
export const snapshotIdText = (provider: SnapshotProviderName, providerId: number | string) => {
  return `${provider}:${providerId}`;
};

/**
 * The provider's own id of the photograph a snapshot id names: what follows its first colon.
 */
export const providerIdOf = (id: SnapshotId) => {
  return pipe(id, String.replace(/^[^:]*:/u, ''));
};
