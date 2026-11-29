import { Schema } from 'effect';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * An image's size in pixels.
 */
export const PixelSizeSchema = Schema.Struct({
  height: Schema.Int.check(Schema.isGreaterThan(0)),
  width: Schema.Int.check(Schema.isGreaterThan(0)),
});

/**
 * The file a provider holds as the photograph's original upload: its size and its media type.
 */
export const SnapshotOriginalSchema = Schema.Struct({
  ...PixelSizeSchema.fields,
  mediaType: Schema.String,
});

/**
 * A preview a provider renders of the photograph: its address, on a host the gallery may load images from, and its
 * size.
 */
export const SnapshotThumbnailSchema = Schema.Struct({
  ...PixelSizeSchema.fields,
  url: Schema.String,
});

/**
 * The licence a provider states for the photograph: its short name (`CC BY-SA 4.0`) and the address of its terms,
 * when the provider gives one.
 */
export const SnapshotLicenceSchema = Schema.Struct({
  name: Schema.String,
  url: Schema.optionalKey(Schema.String),
});

/**
 * A snapshot: a provider photograph the finder found, as one canonical record whatever its provider. It names its
 * provider and the page that describes it there, its title, its creator and its licence when the provider states them, what is known of when it was
 * taken, its original's size and a preview. It is not a Studio image: the finder stores none of its bytes.
 */
export const SnapshotSchema = Schema.Struct({
  captureDate: CaptureDateEvidence,
  creator: Schema.optionalKey(Schema.String),
  id: SnapshotIdSchema,
  licence: Schema.optionalKey(SnapshotLicenceSchema),
  original: SnapshotOriginalSchema,
  provider: SnapshotProviderNameSchema,
  sourceUrl: Schema.String,
  thumbnail: SnapshotThumbnailSchema,
  title: Schema.String,
});

/**
 * A snapshot, as {@link SnapshotSchema} decodes it.
 */
export type Snapshot = typeof SnapshotSchema.Type;
