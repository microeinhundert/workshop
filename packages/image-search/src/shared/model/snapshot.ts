import { Schema } from 'effect';

import { SnapshotAuthenticitySchema } from '#src/shared/model/authenticity.ts';
import { SnapshotCameraSchema } from '#src/shared/model/camera.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { LicenceKindSchema } from '#src/shared/model/licence.ts';
import { SnapshotSettingSchema } from '#src/shared/model/setting.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';
import { SnapshotLocationSchema } from '#src/shared/model/snapshot-location.ts';

/**
 * An image's size in pixels.
 */
export const PixelSizeSchema = Schema.Struct({
  height: Schema.Int.check(Schema.isGreaterThan(0)),
  width: Schema.Int.check(Schema.isGreaterThan(0)),
});

/**
 * An image's size in pixels, as {@link PixelSizeSchema} decodes it.
 */
export type PixelSize = typeof PixelSizeSchema.Type;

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
 * The licence of the photograph: its kind, `unknown` when the provider states none, two that disagree or one the
 * finder cannot classify, and when the provider gives them its short name (`CC BY-SA 4.0`) and the address of its terms.
 */
export const SnapshotLicenceSchema = Schema.Struct({
  kind: LicenceKindSchema,
  name: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
});

/**
 * A snapshot: a provider photograph the finder found, as one canonical record whatever its provider. It names its
 * provider and the page that describes it there, its title, its creator when the provider states one, its licence, the device its EXIF names, how far it can be taken as unprocessed, whether it was taken indoors or outdoors with its evidence, what is known of when it was
 * taken, where it was taken with the evidence for that, its original's size and a preview. It is not a Studio image: the finder stores none of its bytes.
 */
export const SnapshotSchema = Schema.Struct({
  authenticity: SnapshotAuthenticitySchema,
  camera: SnapshotCameraSchema,
  captureDate: CaptureDateEvidence,
  creator: Schema.optionalKey(Schema.String),
  id: SnapshotIdSchema,
  licence: SnapshotLicenceSchema,
  location: SnapshotLocationSchema,
  original: SnapshotOriginalSchema,
  provider: SnapshotProviderNameSchema,
  setting: SnapshotSettingSchema,
  sourceUrl: Schema.String,
  thumbnail: SnapshotThumbnailSchema,
  title: Schema.String,
});

/**
 * A snapshot, as {@link SnapshotSchema} decodes it.
 */
export type Snapshot = typeof SnapshotSchema.Type;
