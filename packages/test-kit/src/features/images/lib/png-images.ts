import { crc32, deflateSync } from 'node:zlib';

import { Array, Bytes, Option, Predicate } from 'effect';

import { uint32 } from '#src/features/images/lib/big-endian.ts';

/**
 * Bytes every PNG file starts with.
 */
const PNG_SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);

/**
 * Pixel and encoding parameters of a generated PNG.
 */
interface PngOptions {
  readonly alpha?: number;
  readonly color?: number;
  readonly compression?: number;
  readonly height?: number;
  readonly icc?: Uint8Array;
  readonly noise?: boolean;
  readonly width?: number;
}

/**
 * Encodes one PNG chunk with its length prefix and CRC suffix.
 */
const chunk = (type: string, data: Uint8Array) => {
  const content = Bytes.concat([new TextEncoder().encode(type), data]);

  return Bytes.concat([uint32(data.length), content, uint32(crc32(content))]);
};

/**
 * IHDR payload for an 8-bit RGB or RGBA image.
 */
const imageHeader = (width: number, height: number, hasAlpha: boolean) => {
  return Bytes.concat([uint32(width), uint32(height), Uint8Array.of(8, hasAlpha ? 6 : 2, 0, 0, 0)]);
};

/**
 * The chunks that tag the image with an embedded ICC profile, or none for an untagged image.
 */
const colorProfileChunks = (icc: Uint8Array | undefined) => {
  if (Predicate.isUndefined(icc)) {
    return [];
  }

  // A profile name, its terminator and compression method 0 (deflate) precede the compressed profile.
  return [chunk('iCCP', Bytes.concat([new TextEncoder().encode('icc'), Uint8Array.of(0, 0), deflateSync(icc)]))];
};

/**
 * Unfiltered scanlines of a single-color image, with an optional uniform alpha channel.
 * Every row starts with filter byte 0 followed by the pixels.
 */
const scanlines = ({
  alpha,
  color,
  height,
  width,
}: Required<Omit<PngOptions, 'alpha' | 'compression' | 'icc' | 'noise'>> & {
  readonly alpha: number | undefined;
}) => {
  const pixel = Predicate.isUndefined(alpha) ? [color, color, color] : [color, color, color, alpha];
  const row = Uint8Array.of(0, ...Array.flatten(Array.replicate(pixel, width)));

  return Bytes.concat(Array.replicate(row, height));
};

/**
 * A reproducible pseudo-random sample for a sample index (an integer hash), so noisy images are the same every run.
 */
const noiseSample = (index: number) => {
  const mixed = Math.imul(index ^ (index >>> 16), 0x04_5d_9f_3b);
  const remixed = Math.imul(mixed ^ (mixed >>> 16), 0x04_5d_9f_3b);

  return (remixed ^ (remixed >>> 16)) & 255;
};

/**
 * Unfiltered scanlines of opaque RGB noise, which no image codec can compress much.
 */
const noisyScanlines = (width: number, height: number) => {
  const rowBytes = width * 3;

  return Bytes.concat(
    Array.makeBy(height, (row) => {
      const samples = Array.makeBy(rowBytes, (column) => {
        return noiseSample(row * rowBytes + column);
      });

      return Uint8Array.of(0, ...samples);
    }),
  );
};

/**
 * Real PNG bytes with controlled dimensions, color or RGB noise, compressed size and, optionally, an embedded ICC
 * profile.
 */
export const png = ({ alpha, color = 96, compression = 6, height = 384, icc, noise = false, width = 512 }: PngOptions = {}): Uint8Array<ArrayBuffer> => {
  const rows = noise
    ? noisyScanlines(width, height)
    : scanlines({
        alpha,
        color,
        height,
        width,
      });

  return Bytes.concat([
    PNG_SIGNATURE,
    chunk('IHDR', imageHeader(width, height, Predicate.isNotUndefined(alpha))),
    ...colorProfileChunks(icc),
    chunk(
      'IDAT',
      deflateSync(rows, {
        level: compression,
      }),
    ),
    chunk('IEND', new Uint8Array()),
  ]);
};

/**
 * The width and height of a PNG image from its header chunk (`IHDR`, right after the signature: its width at byte 16,
 * its height at byte 20, each four bytes big-endian), or none for bytes that are no PNG file.
 */
export const pngSize = (bytes: Uint8Array) => {
  const signed = Array.every(Array.fromIterable(PNG_SIGNATURE), (byte, index) => {
    return bytes[index] === byte;
  });

  if (!signed || bytes.length < 24) {
    return Option.none();
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  return Option.some({
    height: view.getUint32(20),
    width: view.getUint32(16),
  });
};
