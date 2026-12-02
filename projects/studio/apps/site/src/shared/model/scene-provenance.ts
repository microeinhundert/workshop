import { CalendarDateSchema } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import { SnapshotDownloadVariantSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { SnapshotLicenceSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Schema } from 'effect';

/**
 * Where a scene image comes from when a snapshot was attached as the scene, kept with the stored image: the snapshot
 * and its provider, the page that describes the photograph there, its creator when the provider states one, its
 * licence with the address of its terms, the credit line the reuse must carry, whether the licence asks for
 * adaptations to be shared alike, the day the rights were checked and which file of the photograph the scene is made of
 * (the original, or the preview when the original is over the attachment limits).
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
  variant: SnapshotDownloadVariantSchema,
}).annotate({
  identifier: 'SceneProvenance',
});

/**
 * Where a scene image comes from, as {@link SceneProvenanceSchema} decodes it.
 */
export type SceneProvenance = typeof SceneProvenanceSchema.Type;
