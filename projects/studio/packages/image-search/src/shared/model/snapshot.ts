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
 * The licence of the photograph: its kind, `unknown` when the provider states none, two that disagree or one the finder
 * cannot classify, and when the provider gives them its short name (`CC BY-SA 4.0`) and the address of its terms.
 */
export const SnapshotLicenceSchema = Schema.Struct({
  kind: LicenceKindSchema,
  name: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
});

/**
 * The licence of the photograph, as {@link SnapshotLicenceSchema} decodes it.
 */
export type SnapshotLicence = typeof SnapshotLicenceSchema.Type;

/**
 * One place a photograph is known to come from: the id of its snapshot at that provider, the provider and the page that
 * describes it there.
 */
export const SnapshotOriginSchema = Schema.Struct({
  id: SnapshotIdSchema,
  provider: SnapshotProviderNameSchema,
  sourceUrl: Schema.String,
});

/**
 * One place a photograph is known to come from, as {@link SnapshotOriginSchema} decodes it.
 */
export type SnapshotOrigin = typeof SnapshotOriginSchema.Type;

/**
 * A snapshot: a provider photograph the finder found, as one canonical record whatever its provider. It names its
 * provider and the page that describes it there, its title, its creator when the provider states one, its licence, the
 * device its EXIF names, how far it can be taken as unprocessed, whether it was taken indoors or outdoors with its
 * evidence, what is known of when it was taken, where it was taken with the evidence for that, its original's size and
 * a preview. When another provider lists the same origin photograph, `alsoFrom` keeps each of those origins too. It is
 * not a Studio image: the finder stores none of its bytes.
 */
export const SnapshotSchema = Schema.Struct({
  alsoFrom: SnapshotOriginSchema.pipe(Schema.Array, Schema.optionalKey),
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
