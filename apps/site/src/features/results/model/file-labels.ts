import { LookupTable } from '@studio/effect-kit';
import { ByteSize, Function, Number, Option } from 'effect';

/**
 * Bytes in a kilobyte, used to label small downloads.
 */
const BYTES_PER_KILOBYTE = ByteSize.toNumberUnsafe(ByteSize.kibibytes(1));

/**
 * Bytes in a megabyte, used to label downloads of at least one megabyte.
 */
const BYTES_PER_MEGABYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * Display names of the image formats a result can have.
 */
const FORMAT_NAMES = LookupTable.make({
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
});

/**
 * The display name of an image MIME type, or `image` for an unknown type.
 */
export const formatName = (mime: string) => {
  return Option.getOrElse(LookupTable.lookup(FORMAT_NAMES, mime), Function.constant('image'));
};

/**
 * A human-readable file size, rounded up to whole kilobytes below one megabyte.
 */
export const formatSize = (sizeBytes: number) => {
  if (sizeBytes >= BYTES_PER_MEGABYTE) {
    return `${(sizeBytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
  }

  return `${Number.max(1, Math.ceil(sizeBytes / BYTES_PER_KILOBYTE))} KB`;
};

/**
 * An image's pixel dimensions, width first: `1536 × 2048 px`.
 */
export const formatDimensions = (size: { readonly height: number; readonly width: number }) => {
  return `${size.width} × ${size.height} px`;
};
