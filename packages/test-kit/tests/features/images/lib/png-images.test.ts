import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Tuple } from 'effect';

import { iccProfile } from '#src/features/images/lib/icc-profiles.ts';
import { png } from '#src/features/images/lib/png-images.ts';
import { ascii, readUint32 } from '#tests/helpers/image-bytes.ts';

/**
 * Every chunk of a PNG, by its type and data, in file order.
 */
const pngChunks = (bytes: Uint8Array) => {
  return Array.unfold(8, (offset) => {
    if (offset >= bytes.length) {
      return Option.none();
    }

    const length = readUint32(bytes, offset);

    const chunk = {
      data: bytes.subarray(offset + 8, offset + 8 + length),
      type: ascii(bytes, offset + 4, offset + 8),
    };

    return Option.some(Tuple.make(chunk, offset + 12 + length));
  });
};

/**
 * The type of every chunk of a PNG, in file order.
 */
const pngChunkTypes = (bytes: Uint8Array) => {
  return Array.map(pngChunks(bytes), ({ type }) => {
    return type;
  });
};

/**
 * The compressed image data of a PNG.
 */
const imageData = (bytes: Uint8Array) => {
  const idat = Array.findFirst(pngChunks(bytes), ({ type }) => {
    return type === 'IDAT';
  });

  return Option.getOrThrow(idat).data;
};

describe('PNG images', () => {
  it('encodes an opaque RGB image of the requested size', () => {
    const image = png({
      height: 2,
      width: 3,
    });

    assert.deepStrictEqual(pngChunkTypes(image), ['IHDR', 'IDAT', 'IEND']);
    assert.deepStrictEqual([readUint32(image, 16), readUint32(image, 20), image[25]], [3, 2, 2]);
  });

  it('adds an alpha channel and an embedded profile when asked', () => {
    const image = png({
      alpha: 128,
      height: 1,
      icc: iccProfile(),
      width: 1,
    });

    assert.deepStrictEqual(pngChunkTypes(image), ['IHDR', 'iCCP', 'IDAT', 'IEND']);
    assert.strictEqual(image[25], 6);
  });

  it('draws the same noise every time, which compresses far worse than one color', () => {
    const noisy = png({
      height: 32,
      noise: true,
      width: 32,
    });

    const flat = png({
      color: 10,
      height: 32,
      width: 32,
    });

    assert.deepStrictEqual(
      noisy,
      png({
        height: 32,
        noise: true,
        width: 32,
      }),
    );
    assert.isAbove(imageData(noisy).length, imageData(flat).length * 10);
  });
});
