import { PixelSizeSchema, SnapshotIdSchema } from '@microeinhundert/studio-image-search';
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
 * The snapshots to preview, as {@link SnapshotPreviewIdsSchema} decodes them.
 */
export type SnapshotPreviewIds = typeof SnapshotPreviewIdsSchema.Type;

/**
 * The preview of one snapshot: its id and title, the size of its original, and the encoded image, at most 1280 pixels
 * on its longer side.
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
 * The metadata of a preview without its pixels.
 */
export const SnapshotPreviewSummarySchema = SnapshotPreviewSchema.mapFields(Struct.omit(['data']));

/**
 * The metadata of the previews without their pixels.
 */
export const SnapshotPreviewSummariesSchema = Schema.Struct({
  previews: Schema.Array(SnapshotPreviewSummarySchema),
});
