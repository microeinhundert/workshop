import { Array, Effect, HashSet, Predicate } from 'effect';
import { createImageLibrary, type Image, type ImageInput, type ImageMetadata, type ImageOpenOptions } from 'purejsimage/browser';
import { allCodecs } from 'purejsimage/codecs/all';
import { experimentalHeicCodec } from 'purejsimage/codecs/experimental/heic';

import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * The registered codecs: every stable purejsimage codec (`allCodecs`) and its experimental HEIC/HEIF codec, so images
 * open in any format a phone, camera or browser saves. HEIC images commonly carry HEVC/H.265 content that may be
 * subject to third-party patent rights, and purejsimage's MIT license grants no patent rights (purejsimage README,
 * "HEIF / HEIC (experimental)").
 */
const CODECS = [...allCodecs, experimentalHeicCodec];

/**
 * The library that opens images with every registered codec.
 */
const IMAGES = createImageLibrary({
  codecs: CODECS,
});

/**
 * EXIF orientations that rotate the image by 90 degrees and so swap width and height.
 */
const SWAPPED_ORIENTATIONS = HashSet.make(5, 6, 7, 8);

/**
 * An image opened for processing: its pipeline, its metadata, its displayed size after the EXIF orientation and whether
 * its codec can carry its embedded metadata, such as an ICC profile, into an encoded copy.
 */
export interface OpenedImage {
  readonly image: Image;
  readonly keepsMetadata: boolean;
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
 * Whether the codec of the image's format can preserve its embedded metadata.
 */
const codecKeepsMetadata = (metadata: ImageMetadata) => {
  return Array.some(CODECS, (codec) => {
    return codec.format === metadata.format && Predicate.hasProperty(codec, 'preservedMetadata');
  });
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
    keepsMetadata: codecKeepsMetadata(metadata),
    metadata,
    size: orientedDimensions(metadata),
  };

  return opened;
});
