import { CalendarDateSchema } from '@studio/image-search/shared/model/capture-date.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { SnapshotLicenceSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { Schema } from 'effect';

/**
 * Where a scene image comes from when a snapshot was attached as the scene, kept with the stored image: the snapshot
 * and its provider, the page that describes the photograph there, its creator when the provider states one, its
 * licence with the address of its terms, the credit line the reuse must carry, whether the licence asks for
 * adaptations to be shared alike and the day the rights were checked.
 */
export const SceneProvenanceSchema = Schema.Struct({
  attribution: Schema.String,
  checkedOn: CalendarDateSchema,
  creator: Schema.optionalKey(Schema.String),
  licence: SnapshotLicenceSchema,
  provider: SnapshotProviderNameSchema,
  shareAlike: Schema.Boolean,
  snapshotId: SnapshotIdSchema,
  sourceUrl: Schema.String,
}).annotate({
  identifier: 'SceneProvenance',
});

/**
 * Where a scene image comes from, as {@link SceneProvenanceSchema} decodes it.
 */
export type SceneProvenance = typeof SceneProvenanceSchema.Type;
