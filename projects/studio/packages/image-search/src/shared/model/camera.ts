import { Schema } from 'effect';

/**
 * What took the photograph, by its EXIF make: a camera, a phone, or unknown without a make.
 */
export const CameraKindSchema = Schema.Literals(['camera', 'phone', 'unknown']);

/**
 * What took the photograph, as {@link CameraKindSchema} decodes it.
 */
export type CameraKind = typeof CameraKindSchema.Type;

/**
 * The device the file's own EXIF names: its kind and, when written, its make and model.
 */
export const SnapshotCameraSchema = Schema.Struct({
  kind: CameraKindSchema,
  make: Schema.optionalKey(Schema.String),
  model: Schema.optionalKey(Schema.String),
});

/**
 * The device the file's own EXIF names, as {@link SnapshotCameraSchema} decodes it.
 */
export type SnapshotCamera = typeof SnapshotCameraSchema.Type;
