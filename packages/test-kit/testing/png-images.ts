import { crc32, deflateSync } from 'node:zlib';

import { Array, Bytes } from 'effect';

/**
 * Bytes every PNG file starts with.
 */
const PNG_SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);

/**
 * Pixel and encoding parameters of a generated PNG.
 */
interface PngOptions {
  readonly alpha?: number | undefined;
  readonly color?: number;
  readonly compression?: number;
  readonly height?: number;
  readonly width?: number;
}

/**
 * Big-endian 32-bit unsigned integer, the PNG encoding of lengths, dimensions and checksums.
 */
const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);

  return bytes;
};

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
 * Unfiltered scanlines of a single-color image, with an optional uniform alpha channel.
 * Every row starts with filter byte 0 followed by the pixels.
 */
const scanlines = ({ alpha, color, height, width }: Pick<PngOptions, 'alpha'> & Required<Omit<PngOptions, 'alpha' | 'compression'>>) => {
  const pixel = alpha === undefined ? [color, color, color] : [color, color, color, alpha];
  const row = Uint8Array.of(0, ...Array.flatten(Array.replicate(pixel, width)));

  return Bytes.concat(Array.replicate(row, height));
};

/**
 * Real PNG bytes with controlled dimensions, color and compressed size.
 */
export const png = ({ alpha, color = 96, compression = 6, height = 384, width = 512 }: PngOptions = {}): Uint8Array<ArrayBuffer> => {
  const rows = scanlines({
    alpha,
    color,
    height,
    width,
  });

  return Bytes.concat([
    PNG_SIGNATURE,
    chunk('IHDR', imageHeader(width, height, alpha !== undefined)),
    chunk(
      'IDAT',
      deflateSync(rows, {
        level: compression,
      }),
    ),
    chunk('IEND', new Uint8Array()),
  ]);
};
