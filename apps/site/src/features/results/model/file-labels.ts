import { Function, Number, Option, pipe } from 'effect';

import { isKeyOf } from '#src/shared/lib/key-of.ts';

/**
 * Bytes in a kilobyte, used to label small downloads.
 */
const BYTES_PER_KILOBYTE = 1024;

/**
 * Bytes in a megabyte, used to label downloads of at least one megabyte.
 */
const BYTES_PER_MEGABYTE = 1_048_576;

/**
 * Display names of the image formats a result can have.
 */
const FORMAT_NAMES = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The display name of an image MIME type, or `image` for an unknown type.
 */
export const formatName = (mime: string) => {
  return pipe(
    Option.liftPredicate(mime, isKeyOf(FORMAT_NAMES)),
    Option.map((known) => {
      return FORMAT_NAMES[known];
    }),
    Option.getOrElse(Function.constant('image')),
  );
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
