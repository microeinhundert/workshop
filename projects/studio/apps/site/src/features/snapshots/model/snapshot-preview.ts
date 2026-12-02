import { LicenceModeSchema } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { PixelSizeSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Schema, Struct } from 'effect';

/**
 * The most snapshots one inspection previews.
 */
export const MAX_PREVIEWED_SNAPSHOTS = 4;

/**
 * The snapshots to preview, one to {@link MAX_PREVIEWED_SNAPSHOTS}; more are refused.
 */
export const SnapshotPreviewIdsSchema = Schema.Struct({
  ids: Schema.Array(SnapshotIdSchema).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_PREVIEWED_SNAPSHOTS, {
      message: `Inspect at most ${MAX_PREVIEWED_SNAPSHOTS} snapshots at a time`,
    }),
  ),
});

/**
 * What previewing snapshots takes: their ids and the licence mode their rights are checked against, which is the
 * person's saved one.
 */
export const SnapshotPreviewRequestSchema = Schema.Struct({
  ...SnapshotPreviewIdsSchema.fields,
  licenceMode: LicenceModeSchema,
});

/**
 * What previewing snapshots takes, as {@link SnapshotPreviewRequestSchema} decodes it.
 */
export type SnapshotPreviewRequest = typeof SnapshotPreviewRequestSchema.Type;

/**
 * The preview of one snapshot: its id and title, the size of its original, and the encoded image, at most 1280 pixels on
 * its longer side.
 */
export const SnapshotPreviewSchema = Schema.Struct({
  data: Schema.Uint8ArrayFromBase64,
  id: SnapshotIdSchema,
  mime: Schema.Literals(['image/jpeg', 'image/png', 'image/webp']),
  original: PixelSizeSchema,
  size: Schema.Natural,
  title: Schema.String,
});

/**
 * The preview of one snapshot, as {@link SnapshotPreviewSchema} decodes it.
 */
export type SnapshotPreview = typeof SnapshotPreviewSchema.Type;

/**
 * The previews of the snapshots asked for, in the order asked.
 */
export const SnapshotPreviewsSchema = Schema.Struct({
  previews: Schema.Array(SnapshotPreviewSchema),
});

/**
 * The metadata of a preview without its pixels.
 */
export const SnapshotPreviewSummarySchema = SnapshotPreviewSchema.mapFields(Struct.omit(['data']));

/**
 * The metadata of the previews without their pixels.
 */
export const SnapshotPreviewSummariesSchema = Schema.Struct({
  previews: Schema.Array(SnapshotPreviewSummarySchema),
});
