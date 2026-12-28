import { Array, Iterable, Match, Option, Result } from 'effect';

import { type ImageFormat, type ImageInfo, imageProblem, type ImageProblem, type Sides } from '#src/shared/model/image-info.ts';

/**
 * The image formats read from their bytes' signature: every format but SVG, which is text.
 */
type RasterFormat = Exclude<ImageFormat, 'svg'>;

/**
 * The eight bytes every PNG file starts with.
 */
const PNG_SIGNATURE: readonly number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The three bytes every JPEG file starts with.
 */
const JPEG_SIGNATURE: readonly number[] = [0xff, 0xd8, 0xff];

/**
 * The start code of a lossy WebP key frame.
 */
const VP8_START_CODE: readonly number[] = [0x9d, 0x01, 0x2a];

/**
 * JPEG markers that stand alone, without a length: the start and end of the image, a temporary marker and the restart
 * markers.
 */
const STANDALONE_MARKERS: readonly number[] = [0x01, 0xd8, 0xd9, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7];

/**
 * The start-of-frame JPEG markers, which hold the image's size (0xC4, 0xC8 and 0xCC are other segments).
 */
const FRAME_MARKERS: readonly number[] = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];

/**
 * The value range of one 14-bit WebP side.
 */
const WEBP_SIDE_RANGE = 0x40_00;

/**
 * The byte at an offset, or 0 past the end.
 */
const byteAt = (bytes: Uint8Array, offset: number) => {
  return bytes[offset] ?? 0;
};

/**
 * A big-endian unsigned 16-bit number.
 */
const uint16Be = (bytes: Uint8Array, offset: number) => {
  return byteAt(bytes, offset) * 0x1_00 + byteAt(bytes, offset + 1);
};

/**
 * A big-endian unsigned 32-bit number.
 */
const uint32Be = (bytes: Uint8Array, offset: number) => {
  return uint16Be(bytes, offset) * 0x1_00_00 + uint16Be(bytes, offset + 2);
};

/**
 * A little-endian unsigned number of the given bytes.
 */
const uintLe = (bytes: Uint8Array, offset: number, length: number) => {
  return Array.reduceRight(Array.range(offset, offset + length - 1), 0, (value, index) => {
    return value * 0x1_00 + byteAt(bytes, index);
  });
};

/**
 * The ASCII text of a byte range.
 */
const asciiAt = (bytes: Uint8Array, offset: number, length: number) => {
  return String.fromCodePoint(...bytes.subarray(offset, offset + length));
};

/**
 * Whether the bytes at an offset are the given bytes.
 */
const hasBytesAt = (bytes: Uint8Array, offset: number, expected: readonly number[]) => {
  return Array.every(expected, (byte, index) => {
    return byteAt(bytes, offset + index) === byte;
  });
};

/**
 * The raster format bytes hold, read from their signature.
 */
const rasterFormatOf = (bytes: Uint8Array): Option.Option<RasterFormat> => {
  if (hasBytesAt(bytes, 0, PNG_SIGNATURE)) {
    return Option.some('png');
  }

  if (hasBytesAt(bytes, 0, JPEG_SIGNATURE)) {
    return Option.some('jpeg');
  }

  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return Option.some('webp');
  }

  return Option.none();
};

/**
 * A size in pixels.
 */
const sides = (width: number, height: number): Option.Option<Sides> => {
  return Option.some({
    height,
    width,
  });
};

/**
 * The size of a PNG image, from its header chunk.
 */
const pngSides = (bytes: Uint8Array) => {
  if (bytes.length < 24 || asciiAt(bytes, 12, 4) !== 'IHDR') {
    return Option.none<Sides>();
  }

  return sides(uint32Be(bytes, 16), uint32Be(bytes, 20));
};

/**
 * The size a JPEG start-of-frame segment at an offset holds.
 */
const jpegFrameSides = (bytes: Uint8Array, offset: number) => {
  if (offset + 9 > bytes.length) {
    return Option.none<Sides>();
  }

  return sides(uint16Be(bytes, offset + 7), uint16Be(bytes, offset + 5));
};

/**
 * How far the JPEG marker at an offset reaches: a fill byte one, a standalone marker two, a segment its length after
 * the marker.
 */
const jpegStep = (bytes: Uint8Array, offset: number, marker: number) => {
  if (marker === 0xff) {
    return 1;
  }

  if (Array.contains(STANDALONE_MARKERS, marker)) {
    return 2;
  }

  return 2 + uint16Be(bytes, offset + 2);
};

/**
 * The offsets of the markers of a JPEG image from an offset on, while each holds a marker. A lazy walk, so a file of
 * any number of fill bytes and segments cannot exhaust the stack.
 */
const jpegMarkerOffsets = (bytes: Uint8Array, start: number) => {
  return Iterable.unfold<number, number>(start, (offset) => {
    if (offset + 4 > bytes.length || byteAt(bytes, offset) !== 0xff) {
      return Option.none();
    }

    return Option.some([offset, offset + jpegStep(bytes, offset, byteAt(bytes, offset + 1))]);
  });
};

/**
 * The size of a JPEG image, from the first start-of-frame segment at or after an offset.
 */
const jpegSides = (bytes: Uint8Array, start: number): Option.Option<Sides> => {
  const frame = Iterable.findFirst(jpegMarkerOffsets(bytes, start), (offset) => {
    return Array.contains(FRAME_MARKERS, byteAt(bytes, offset + 1));
  });

  return Option.flatMap(frame, (offset) => {
    return jpegFrameSides(bytes, offset);
  });
};

/**
 * The size of a lossy WebP image.
 */
const vp8Sides = (bytes: Uint8Array) => {
  if (bytes.length < 30 || !hasBytesAt(bytes, 23, VP8_START_CODE)) {
    return Option.none<Sides>();
  }

  return sides(uintLe(bytes, 26, 2) % WEBP_SIDE_RANGE, uintLe(bytes, 28, 2) % WEBP_SIDE_RANGE);
};

/**
 * The size of a lossless WebP image.
 */
const vp8lSides = (bytes: Uint8Array) => {
  if (bytes.length < 25 || byteAt(bytes, 20) !== 0x2f) {
    return Option.none<Sides>();
  }

  const bits = uintLe(bytes, 21, 4);

  return sides((bits % WEBP_SIDE_RANGE) + 1, (Math.floor(bits / WEBP_SIDE_RANGE) % WEBP_SIDE_RANGE) + 1);
};

/**
 * The size of an extended WebP image.
 */
const vp8xSides = (bytes: Uint8Array) => {
  if (bytes.length < 30) {
    return Option.none<Sides>();
  }

  return sides(uintLe(bytes, 24, 3) + 1, uintLe(bytes, 27, 3) + 1);
};

/**
 * The size of a WebP image, from its lossy, lossless or extended header.
 */
const webpSides = (bytes: Uint8Array) => {
  return Match.value(asciiAt(bytes, 12, 4)).pipe(
    Match.when('VP8 ', () => {
      return vp8Sides(bytes);
    }),
    Match.when('VP8L', () => {
      return vp8lSides(bytes);
    }),
    Match.when('VP8X', () => {
      return vp8xSides(bytes);
    }),
    Match.orElse(() => {
      return Option.none<Sides>();
    }),
  );
};

/**
 * The size of a raster image of a known format.
 */
const rasterSides = (bytes: Uint8Array, format: RasterFormat) => {
  return Match.value(format).pipe(
    Match.when('png', () => {
      return pngSides(bytes);
    }),
    Match.when('jpeg', () => {
      return jpegSides(bytes, 2);
    }),
    Match.when('webp', () => {
      return webpSides(bytes);
    }),
    Match.exhaustive,
  );
};

/**
 * Requires a raster image to be a PNG, JPEG or WebP image of the format its extension promises, and reads its size.
 * What size it may have is each platform's rule.
 */
export const requireRasterImage = (bytes: Uint8Array, expected: ImageFormat): Result.Result<ImageInfo, ImageProblem> => {
  const detected = rasterFormatOf(bytes);

  if (Option.isSome(detected) && detected.value !== expected) {
    return Result.fail(imageProblem('raster_image_extension_content_mismatch', `holds a ${detected.value} image, not the ${expected} its extension names`));
  }

  return Option.match(
    Option.flatMap(detected, (format) => {
      return rasterSides(bytes, format);
    }),
    {
      onNone: () => {
        return Result.fail(imageProblem('raster_image_decode_failed', `is not a ${expected} image that can be decoded`));
      },
      onSome: (found) => {
        return Result.succeed({
          format: expected,
          ...found,
        });
      },
    },
  );
};
