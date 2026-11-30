import { LookupTable } from '@studio/effect-kit';
import { Array, type Option, pipe, Schema, String } from 'effect';

/**
 * The media types a downloaded file may have: the formats the providers hold originals in.
 */
export const SnapshotFileMediaTypeSchema = Schema.Literals(['image/jpeg', 'image/png', 'image/tiff', 'image/webp']);

/**
 * A media type a downloaded file may have, as {@link SnapshotFileMediaTypeSchema} decodes it.
 */
export type SnapshotFileMediaType = typeof SnapshotFileMediaTypeSchema.Type;

/**
 * The file extension each media type is saved under.
 */
const EXTENSIONS = LookupTable.make<SnapshotFileMediaType, string>({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/tiff': 'tiff',
  'image/webp': 'webp',
});

/**
 * The extension a file of this media type is saved under, without the dot.
 */
export const fileExtensionOf = (mediaType: SnapshotFileMediaType) => {
  return LookupTable.get(EXTENSIONS, mediaType);
};

/**
 * Decodes a media type name as one of the allowed ones.
 */
const decodeMediaType = Schema.decodeUnknownOption(SnapshotFileMediaTypeSchema);

/**
 * The allowed media type a `Content-Type` value names, ignoring its parameters and its case; none for any other type.
 */
export const fileMediaTypeOf = (contentType: string): Option.Option<SnapshotFileMediaType> => {
  return pipe(contentType, String.split(';'), Array.headNonEmpty, String.trim, String.toLowerCase, decodeMediaType);
};
