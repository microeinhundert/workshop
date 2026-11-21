import { Effect, HashSet } from 'effect';
import { createImageLibrary, type Image, type ImageInput, type ImageMetadata, type ImageOpenOptions } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';

import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * The codec library, limited to the formats uploads and the generator produce.
 */
const IMAGES = createImageLibrary({
  codecs: [jpegCodec, pngCodec, webpCodec],
});

/**
 * EXIF orientations that rotate the image by 90 degrees and so swap width and height.
 */
const SWAPPED_ORIENTATIONS = HashSet.make(5, 6, 7, 8);

/**
 * An image opened for processing: its pipeline, its metadata and its displayed size after the EXIF orientation.
 */
export interface OpenedImage {
  readonly image: Image;
  readonly metadata: ImageMetadata;
  readonly size: Dimensions;
}

/**
 * The displayed dimensions of an image, after applying its EXIF orientation.
 */
const orientedDimensions = (metadata: ImageMetadata): Dimensions => {
  if (!HashSet.has(SWAPPED_ORIENTATIONS, metadata.orientation ?? 1)) {
    return {
      height: metadata.height,
      width: metadata.width,
    };
  }

  return {
    height: metadata.width,
    width: metadata.height,
  };
};

/**
 * Opens an image within the given limits and reads its metadata and displayed size; a codec rejection becomes the
 * caller's failure.
 */
export const openImage = Effect.fnUntraced(function* <Failure>(input: ImageInput, options: ImageOpenOptions, failure: (cause: unknown) => Failure) {
  const image = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return IMAGES.open(input, {
        ...options,
        signal,
      });
    },
  });

  const metadata = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return image.metadata({
        signal,
      });
    },
  });

  const opened: OpenedImage = {
    image,
    metadata,
    size: orientedDimensions(metadata),
  };

  return opened;
});
