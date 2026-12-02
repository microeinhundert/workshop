import { Schema, Struct } from 'effect';

import { CalendarDateSchema } from '#src/shared/model/capture-date.ts';
import { SnapshotSchema, SnapshotThumbnailSchema } from '#src/shared/model/snapshot.ts';

/**
 * What the file's own EXIF says of the exposure and the lens: the f-number, the exposure time as written (`1/250`), the
 * focal length in millimetres, the ISO speed and the lens model. Serial numbers and the owner's name are never read, so
 * no field names a device or a person; each field is left out when the file states none.
 */
export const SnapshotExifSchema = Schema.Struct({
  aperture: Schema.optionalKey(Schema.Finite),
  exposureTime: Schema.optionalKey(Schema.String),
  focalLength: Schema.optionalKey(Schema.Finite),
  iso: Schema.optionalKey(Schema.Int),
  lens: Schema.optionalKey(Schema.String),
});

/**
 * What the file's own EXIF says, as {@link SnapshotExifSchema} decodes it.
 */
export type SnapshotExif = typeof SnapshotExifSchema.Type;

/**
 * A size in bytes a provider states: a whole number, never negative, which `ByteSize.bytes` takes without throwing.
 */
export const ByteCountSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * The file a person downloads: the address of the provider's original, on a host the finder knows, and its size in
 * bytes when the provider states it.
 */
export const SnapshotDownloadSchema = Schema.Struct({
  bytes: Schema.optionalKey(ByteCountSchema),
  url: Schema.String,
});

/**
 * A snapshot with everything its detail view shows, which the provider answers for one file on request: the snapshot's
 * own facts without the grid's thumbnail, the larger preview to fit the window, the description as plain text, the
 * creator's required attribution and the reuse restrictions the file's page states, the EXIF without serial numbers,
 * the date the file was uploaded (never a capture date) and the download variant of the original, when it is on a
 * known host.
 */
export const SnapshotDetailSchema = SnapshotSchema.mapFields(Struct.omit(['thumbnail'])).mapFields(
  Struct.assign({
    attribution: Schema.optionalKey(Schema.String),
    description: Schema.optionalKey(Schema.String),
    download: Schema.optionalKey(SnapshotDownloadSchema),
    exif: SnapshotExifSchema,
    preview: SnapshotThumbnailSchema,
    restrictions: Schema.Array(Schema.String),
    uploadDate: Schema.optionalKey(CalendarDateSchema),
  }),
);

/**
 * A snapshot with everything its detail view shows, as {@link SnapshotDetailSchema} decodes it.
 */
export type SnapshotDetail = typeof SnapshotDetailSchema.Type;
