import { LookupTable } from '@studio/effect-kit';
import { ByteSize, Function, Option, pipe } from 'effect';

/**
 * The smallest size a download is labelled with, so a tiny file never reads as a few bytes or `0 B`.
 */
const SMALLEST_LABELLED_SIZE = ByteSize.kibibytes(1);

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
 * A file size of `sizeBytes` bytes in the largest binary unit below it, with at most one decimal (`77.6 KiB`,
 * `2.5 MiB`), and at least `1 KiB`; a count that is no size of bytes (negative or fractional) is labelled as the
 * smallest.
 */
export const formatSize = (sizeBytes: number) => {
  return pipe(ByteSize.fromInput(sizeBytes), Option.getOrElse(Function.constant(SMALLEST_LABELLED_SIZE)), ByteSize.max(SMALLEST_LABELLED_SIZE), (size) => {
    return ByteSize.format(size, {
      precision: 1,
      system: 'binary',
    });
  });
};

/**
 * An image's pixel dimensions, width first: `1536 × 2048 px`.
 */
export const formatDimensions = (size: { readonly height: number; readonly width: number }) => {
  return `${size.width} × ${size.height} px`;
};
