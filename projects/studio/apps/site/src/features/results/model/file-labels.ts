import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Option } from 'effect';

import { byteSizeLabel } from '#src/shared/lib/byte-size-label.ts';

/**
 * The smallest size a download is labelled with, in bytes (1 KiB), so a tiny file never reads as a few bytes or `0 B`.
 */
const SMALLEST_LABELLED_BYTES = 1024;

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
  return Option.getOrElse(FORMAT_NAMES.lookup(mime), Function.constant('image'));
};

/**
 * What the action that downloads an image of a format is called.
 */
export const downloadLabel = (format: string) => {
  return `Download ${format}`;
};

/**
 * A file size of `sizeBytes` bytes in the largest binary unit below it, with at most one decimal (`77.6 KiB`,
 * `2.5 MiB`), and at least `1 KiB`; a count that is no size of bytes (negative or fractional) is labelled as the
 * smallest.
 */
export const formatSize = (sizeBytes: number) => {
  return byteSizeLabel(Number.isSafeInteger(sizeBytes) && sizeBytes > SMALLEST_LABELLED_BYTES ? sizeBytes : SMALLEST_LABELLED_BYTES, 'binary');
};

/**
 * An image's pixel dimensions, width first: `1536 × 2048 px`.
 */
export const formatDimensions = (size: { readonly height: number; readonly width: number }) => {
  return `${size.width} × ${size.height} px`;
};
