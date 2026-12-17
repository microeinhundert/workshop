import { Array, Function, Option, Result, String } from 'effect';

import type { ImageInfo, ImageProblem } from '#src/shared/model/image-sides.ts';

/**
 * Four ASCII characters as bytes.
 */
const ascii = (text: string) => {
  return Array.map(Array.fromIterable(text), (character) => {
    return Option.getOrElse(String.codePointAt(character, 0), Function.constant(0));
  });
};

/**
 * A little-endian unsigned number as the given count of bytes.
 */
const uintLe = (value: number, length: number) => {
  return Array.makeBy(length, (index) => {
    return Math.floor(value / 0x1_00 ** index) % 0x1_00;
  });
};

/**
 * A big-endian unsigned 16-bit number as two bytes.
 */
const uint16Be = (value: number) => {
  return [Math.floor(value / 0x1_00) % 0x1_00, value % 0x1_00];
};

/**
 * The twelve bytes every WebP file starts with: `RIFF`, a size and `WEBP`.
 */
const WEBP_HEADER = [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')];

/**
 * A JPEG image of the given size: its start marker, an application segment and a baseline start-of-frame segment,
 * which is all the checks read.
 */
export const jpegBytes = (width: number, height: number) => {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, ...uint16Be(height), ...uint16Be(width), 0x01]);
};

/**
 * A JPEG image whose first segment after the start marker is the given bytes, then a start-of-frame segment of the
 * given size, for markers the reader must skip.
 */
export const jpegBytesAfter = (segment: readonly number[], width: number, height: number) => {
  return new Uint8Array([0xff, 0xd8, ...segment, 0xff, 0xc0, 0x00, 0x0b, 0x08, ...uint16Be(height), ...uint16Be(width), 0x01]);
};

/**
 * A lossy WebP image of the given size.
 */
export const webpLossyBytes = (width: number, height: number) => {
  return new Uint8Array([...WEBP_HEADER, ...ascii('VP8 '), 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, ...uintLe(width, 2), ...uintLe(height, 2)]);
};

/**
 * A lossless WebP image of the given size.
 */
export const webpLosslessBytes = (width: number, height: number) => {
  return new Uint8Array([...WEBP_HEADER, ...ascii('VP8L'), 0, 0, 0, 0, 0x2f, ...uintLe(width - 1 + (height - 1) * 0x40_00, 4)]);
};

/**
 * An extended WebP image of the given size.
 */
export const webpExtendedBytes = (width: number, height: number) => {
  return new Uint8Array([...WEBP_HEADER, ...ascii('VP8X'), 0, 0, 0, 0, 0, 0, 0, 0, ...uintLe(width - 1, 3), ...uintLe(height - 1, 3)]);
};

/**
 * A WebP file of a chunk type the reader does not know.
 */
export const webpUnknownBytes = () => {
  return new Uint8Array([...WEBP_HEADER, ...ascii('ABCD'), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
};

/**
 * A GIF image of the given size, a format the host does not accept.
 */
export const gifBytes = (width: number, height: number) => {
  return new Uint8Array([...ascii('GIF89a'), width % 0x1_00, Math.floor(width / 0x1_00), height % 0x1_00, Math.floor(height / 0x1_00), 0, 0, 0]);
};

/**
 * Bytes of a file with the given text, such as an SVG.
 */
export const textBytes = (text: string) => {
  return new TextEncoder().encode(text);
};

/**
 * The problem an image check refused with, or an empty code and message for an accepted image.
 */
export const problemOf = (result: Result.Result<ImageInfo, ImageProblem>): ImageProblem => {
  return Result.match(result, {
    onFailure: (problem) => {
      return problem;
    },
    onSuccess: () => {
      return {
        code: '',
        message: '',
      };
    },
  });
};
